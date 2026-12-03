(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const fs = require('fs');
  const path = require('path');
  const { execFileSync } = require('child_process');

  const ALLOWED_PREFIXES = ['icons/', 'src/'];
  const ALLOWED_EXACT = new Set(['manifest.json']);

  function isAllowedZipEntry(entryPath) {
    const normalized = entryPath.replace(/\\/g, '/').replace(/^\.\//, '');
    if (!normalized || normalized.endsWith('/')) return true;
    if (ALLOWED_EXACT.has(normalized)) return true;
    return ALLOWED_PREFIXES.some((prefix) => normalized.startsWith(prefix));
  }

  function printManualSteps(zipPath) {
    console.error('No supported zip tool (PowerShell Compress-Archive or zip) was found.');
    console.error('Manual packaging steps:');
    console.error('1. Copy only manifest.json, icons/, and src/ into a clean staging folder.');
    console.error(`2. Compress those three items into ${zipPath}.`);
    console.error('3. Verify no docs/, tests/, scripts/, README.md, or PROGRESS.md are inside.');
  }

  function listZipEntriesWindows(zipPath) {
    const psScript = [
      'Add-Type -AssemblyName System.IO.Compression.FileSystem;',
      `$zip = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/'/g, "''")}');`,
      'try { $zip.Entries | ForEach-Object { $_.FullName } } finally { $zip.Dispose() }',
    ].join(' ');
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', psScript], {
      encoding: 'utf8',
    });
    return out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function listZipEntriesPosix(zipPath) {
    const out = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' });
    return out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function copyDirSync(src, dest) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      if (entry.isDirectory()) {
        copyDirSync(srcPath, destPath);
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }

  function buildUnpackedDir(rootDir, unpackedDir) {
    if (fs.existsSync(unpackedDir)) {
      fs.rmSync(unpackedDir, { recursive: true, force: true });
    }
    fs.mkdirSync(unpackedDir, { recursive: true });
    fs.copyFileSync(
      path.join(rootDir, 'manifest.json'),
      path.join(unpackedDir, 'manifest.json')
    );
    copyDirSync(path.join(rootDir, 'icons'), path.join(unpackedDir, 'icons'));
    copyDirSync(path.join(rootDir, 'src'), path.join(unpackedDir, 'src'));
  }

  function packageExtension(rootDir) {
    const manifestPath = path.join(rootDir, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const version = manifest.version || '0.0.0';
    const distDir = path.join(rootDir, 'dist');
    const unpackedDir = path.join(distDir, 'shared-memory-ai');
    const zipName = `shared-memory-ai-v${version}.zip`;
    const zipPath = path.join(distDir, zipName);

    fs.mkdirSync(distDir, { recursive: true });
    buildUnpackedDir(rootDir, unpackedDir);
    if (fs.existsSync(zipPath)) {
      fs.unlinkSync(zipPath);
    }

    let entries = [];
    try {
      if (process.platform === 'win32') {
        const psBuild = [
          "$ProgressPreference = 'SilentlyContinue';",
          'Compress-Archive',
          "-Path 'manifest.json','icons','src'",
          `-DestinationPath '${zipPath.replace(/'/g, "''")}'`,
          '-Force',
        ].join(' ');
        execFileSync('powershell.exe', ['-NoProfile', '-Command', psBuild], {
          cwd: rootDir,
          encoding: 'utf8',
        });
        entries = listZipEntriesWindows(zipPath);
      } else {
        execFileSync('zip', ['-r', zipPath, 'manifest.json', 'icons', 'src'], {
          cwd: rootDir,
          encoding: 'utf8',
        });
        entries = listZipEntriesPosix(zipPath);
      }
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        printManualSteps(zipPath);
        process.exitCode = 1;
        return null;
      }
      throw err;
    }

    const normalized = entries.map((e) => e.replace(/\\/g, '/'));
    const extra = normalized.filter((e) => !isAllowedZipEntry(e));
    const hasManifest = normalized.includes('manifest.json');

    console.log(`Built ${path.relative(rootDir, unpackedDir)} (ready for Load unpacked)`);
    console.log(`Built ${path.relative(rootDir, zipPath)} (${normalized.length} entries):`);
    for (const entry of normalized) {
      console.log(`  ${entry}`);
    }

    if (!hasManifest) {
      throw new Error('Zip archive is missing manifest.json');
    }
    if (extra.length > 0) {
      throw new Error(`Unexpected files inside zip: ${extra.join(', ')}`);
    }

    return { unpackedDir, zipPath, entries: normalized };
  }

  SMAI.package = { isAllowedZipEntry, packageExtension };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.package;

  if (typeof require !== 'undefined' && require.main === module) {
    try {
      packageExtension(path.resolve(__dirname, '..'));
    } catch (err) {
      console.error('Packaging failed:', err && err.message ? err.message : err);
      process.exitCode = 1;
    }
  }
})();
