(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const fs = require('fs');
  const path = require('path');
  const { execFileSync } = require('child_process');

  const EXPECTED_CONTENT_SCRIPTS = [
    'src/shared/constants.js',
    'src/shared/compact.js',
    'src/content/adapters/claude.js',
    'src/content/adapters/chatgpt.js',
    'src/content/adapters/gemini.js',
    'src/content/adapters/perplexity.js',
    'src/content/toast.js',
    'src/content/inject.js',
    'src/content/capture.js',
    'src/content/doctor.js',
    'src/content/main.js',
  ];

  const ALLOWED_URLS = new Set([
    'https://claude.ai/',
    'https://chatgpt.com/',
    'https://gemini.google.com/',
    'https://www.perplexity.ai/',
  ]);

  const FORBIDDEN_PATTERNS = [
    { label: 'innerHTML', regex: /\binnerHTML\b/ },
    { label: 'outerHTML', regex: /\bouterHTML\b/ },
    { label: 'insertAdjacentHTML', regex: /\binsertAdjacentHTML\b/ },
    { label: 'eval(', regex: /\beval\s*\(/ },
    { label: 'new Function', regex: /\bnew\s+Function\b/ },
  ];

  function walkFiles(dir) {
    if (!fs.existsSync(dir)) return [];
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...walkFiles(fullPath));
      } else {
        results.push(fullPath);
      }
    }
    return results;
  }

  function collectManifestFiles(manifest) {
    const files = [];
    if (manifest.background && manifest.background.service_worker) {
      files.push(manifest.background.service_worker);
    }
    if (manifest.action) {
      if (manifest.action.default_popup) files.push(manifest.action.default_popup);
      if (typeof manifest.action.default_icon === 'string') {
        files.push(manifest.action.default_icon);
      } else if (manifest.action.default_icon && typeof manifest.action.default_icon === 'object') {
        files.push(...Object.values(manifest.action.default_icon));
      }
    }
    if (manifest.icons && typeof manifest.icons === 'object') {
      files.push(...Object.values(manifest.icons));
    }
    if (Array.isArray(manifest.content_scripts)) {
      for (const cs of manifest.content_scripts) {
        if (Array.isArray(cs.js)) files.push(...cs.js);
        if (Array.isArray(cs.css)) files.push(...cs.css);
      }
    }
    return [...new Set(files)];
  }

  function checkManifest(rootDir) {
    const checks = [];
    const manifestPath = path.join(rootDir, 'manifest.json');
    let manifest = null;

    try {
      const raw = fs.readFileSync(manifestPath, 'utf8');
      manifest = JSON.parse(raw);
      checks.push({ name: 'manifest parses', ok: true });
    } catch (err) {
      checks.push({
        name: 'manifest parses',
        ok: false,
        detail: err && err.message ? err.message : 'invalid JSON',
      });
      return checks;
    }

    const nameOk = typeof manifest.name === 'string' && manifest.name.length > 0 && manifest.name.length <= 45;
    checks.push({
      name: 'manifest name <= 45',
      ok: nameOk,
      detail: typeof manifest.name === 'string' ? `length=${manifest.name.length}` : 'missing name',
    });

    const descOk =
      typeof manifest.description === 'string' &&
      manifest.description.length > 0 &&
      manifest.description.length <= 132;
    checks.push({
      name: 'manifest description <= 132',
      ok: descOk,
      detail:
        typeof manifest.description === 'string'
          ? `length=${manifest.description.length}`
          : 'missing description',
    });

    const referenced = collectManifestFiles(manifest);
    const missing = referenced.filter((rel) => !fs.existsSync(path.join(rootDir, rel)));
    checks.push({
      name: 'manifest referenced files exist',
      ok: referenced.length > 0 && missing.length === 0,
      detail: missing.length > 0 ? `missing: ${missing.join(', ')}` : `${referenced.length} files`,
    });

    const cs = Array.isArray(manifest.content_scripts) ? manifest.content_scripts : [];
    const actualJs = cs.length === 1 && Array.isArray(cs[0].js) ? cs[0].js : [];
    const orderOk =
      actualJs.length === EXPECTED_CONTENT_SCRIPTS.length &&
      EXPECTED_CONTENT_SCRIPTS.every((file, idx) => actualJs[idx] === file);
    checks.push({
      name: 'content_scripts order matches docs/02',
      ok: orderOk,
      detail: orderOk ? `${actualJs.length} scripts` : 'order or count mismatch',
    });

    return checks;
  }

  function checkSyntax(rootDir, srcFiles) {
    const jsFiles = srcFiles.filter((f) => f.endsWith('.js'));
    const failed = [];
    for (const file of jsFiles) {
      try {
        execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
      } catch (err) {
        failed.push(path.relative(rootDir, file));
      }
    }
    return {
      name: 'all src JS files pass node --check',
      ok: jsFiles.length > 0 && failed.length === 0,
      detail: failed.length > 0 ? `failed: ${failed.join(', ')}` : `${jsFiles.length} files`,
    };
  }

  function checkForbiddenPatterns(rootDir, srcFiles) {
    const hits = [];
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(rootDir, file).replace(/\\/g, '/');
      for (const pat of FORBIDDEN_PATTERNS) {
        if (pat.regex.test(content)) {
          hits.push(`${rel} (${pat.label})`);
        }
      }
      if (file.endsWith('.html')) {
        if (/\son[a-z]+\s*=/i.test(content)) {
          hits.push(`${rel} (inline event handler)`);
        }
        const inlineScript = /<script(?![^>]*\bsrc=)[^>]*>/i;
        if (inlineScript.test(content)) {
          hits.push(`${rel} (inline script)`);
        }
      }
    }
    return {
      name: 'no forbidden patterns in src/',
      ok: hits.length === 0,
      detail: hits.length > 0 ? hits.join('; ') : 'clean',
    };
  }

  function checkUrls(rootDir, srcFiles) {
    const hits = [];
    const urlRegex = /https?:\/\/[^\s'"`)]+/g;
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(rootDir, file).replace(/\\/g, '/');
      const matches = content.match(urlRegex) || [];
      for (const match of matches) {
        const isAllowedConstantsUrl = rel === 'src/shared/constants.js' && ALLOWED_URLS.has(match);
        if (!isAllowedConstantsUrl) {
          hits.push(`${rel}: ${match}`);
        }
      }
    }
    return {
      name: 'no unexpected http(s) URLs in src/',
      ok: hits.length === 0,
      detail: hits.length > 0 ? hits.join('; ') : 'clean',
    };
  }

  function validateProject(rootDir) {
    const checks = checkManifest(rootDir);
    const srcDir = path.join(rootDir, 'src');
    const srcFiles = walkFiles(srcDir);

    checks.push(checkSyntax(rootDir, srcFiles));
    checks.push(checkForbiddenPatterns(rootDir, srcFiles));
    checks.push(checkUrls(rootDir, srcFiles));

    const ok = checks.every((c) => c.ok);
    return { ok, checks };
  }

  function runCli(rootDir) {
    const result = validateProject(rootDir);
    for (const check of result.checks) {
      const tag = check.ok ? 'PASS' : 'FAIL';
      const suffix = check.detail ? ` (${check.detail})` : '';
      console.log(`${tag} ${check.name}${suffix}`);
    }
    if (!result.ok) {
      process.exitCode = 1;
    }
    return result;
  }

  SMAI.validate = { validateProject, runCli, EXPECTED_CONTENT_SCRIPTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.validate;

  if (typeof require !== 'undefined' && require.main === module) {
    runCli(path.resolve(__dirname, '..'));
  }
})();
