import * as fs from 'fs';
import * as path from 'path';

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Clock Discipline Enforcement', () => {
  it('verifies no direct system time calls (Date.now() / new Date()) exist outside ClockService', () => {
    const srcDir = path.resolve(__dirname, '../src');
    const files = collectTsFiles(srcDir);
    const violations: string[] = [];

    for (const file of files) {
      if (file.endsWith('clock.service.ts')) continue;
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
        if (/\bDate\.now\s*\(\s*\)/.test(line) || /\bnew\s+Date\s*\(\s*\)/.test(line)) {
          violations.push(`${path.relative(srcDir, file)}:${idx + 1} -> ${trimmed}`);
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
