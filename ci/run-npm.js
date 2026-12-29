'use strict';

// Execute only the assignment's fixed npm commands. Exit 10 means an expected
// test/coverage limitation (NOT_A_PASS); exit 20 means an unreliable/failed run.
// Raw npm exit codes are saved separately and are never replaced in evidence.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const logDirectory = path.join(root, 'logs');
const action = process.argv[2];
const actions = new Set(['install', 'test', 'coverage', 'audit']);
const isWindows = process.platform === 'win32';

if (process.argv.length !== 3 || !actions.has(action)) {
    console.error('Usage: node ci/run-npm.js install|test|coverage|audit');
    process.exit(20);
}

fs.mkdirSync(logDirectory, { recursive: true });

function writeJson(name, value) {
    fs.writeFileSync(path.join(logDirectory, name), `${JSON.stringify(value, null, 2)}\n`);
}

function saveVerdict(verdict, details, helperExitCode) {
    const result = {
        action,
        verdict,
        details,
        helperExitCode,
        jobName: process.env.JOB_NAME || null,
        buildNumber: process.env.BUILD_NUMBER || null,
        gitCommit: process.env.GIT_COMMIT || null,
        recordedAt: new Date().toISOString()
    };
    writeJson(`${action}-result.json`, result);
    console.log(`\n[verdict] ${verdict}: ${details}`);
    console.log(`[evidence] logs/${action}-result.json`);
    process.exitCode = helperExitCode;
}

function execute(name, arguments_, timeoutMs, jsonOutput = false) {
    return new Promise((resolve) => {
        const startedAt = new Date().toISOString();
        const startedMs = Date.now();
        const outputName = `${name}.${jsonOutput ? 'json' : 'txt'}`;
        const outputPath = path.join(logDirectory, outputName);
        const stderrName = jsonOutput ? `${name}.stderr.txt` : outputName;
        const stderrPath = path.join(logDirectory, stderrName);
        const command = `npm ${arguments_.join(' ')}`;
        fs.writeFileSync(outputPath, jsonOutput ? '' : `[command] ${command}\n[started] ${startedAt}\n`);
        if (jsonOutput) fs.writeFileSync(stderrPath, '');

        console.log(`\n[command] ${command}`);
        console.log(`[runtime] Node ${process.version}; ${process.platform}; directory ${root}`);
        if (jsonOutput) console.log(`[evidence] JSON output is saved to logs/${outputName}; a validated summary follows.`);

        // cmd.exe is needed for npm.cmd on Windows. Only fixed arguments from
        // this file enter the command string; no user-supplied shell text is used.
        const executable = isWindows ? (process.env.ComSpec || 'cmd.exe') : 'npm';
        const commandArguments = isWindows
            ? ['/d', '/s', '/c', `npm.cmd ${arguments_.join(' ')}`]
            : arguments_;
        const child = spawn(executable, commandArguments, {
            cwd: root,
            env: {
                ...process.env,
                CI: 'true',
                SNYK_DISABLE_ANALYTICS: '1',
                SNYK_CFG_DISABLE_ANALYTICS: '1'
            },
            windowsHide: true,
            detached: !isWindows,
            stdio: ['ignore', 'pipe', 'pipe']
        });

        const stdout = [];
        const stderr = [];
        let spawnError = null;
        let timedOut = false;
        let killTimer;
        const timer = setTimeout(() => {
            timedOut = true;
            console.error(`[timeout] ${command} exceeded ${timeoutMs / 1000} seconds.`);
            if (isWindows && child.pid) {
                spawnSync('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
                    windowsHide: true,
                    stdio: 'ignore',
                    timeout: 10000
                });
            } else if (child.pid) {
                try { process.kill(-child.pid, 'SIGTERM'); } catch (_) { child.kill('SIGTERM'); }
                killTimer = setTimeout(() => {
                    try { process.kill(-child.pid, 'SIGKILL'); } catch (_) { child.kill('SIGKILL'); }
                }, 5000);
                killTimer.unref();
            }
        }, timeoutMs);
        timer.unref();

        child.stdout.on('data', (chunk) => {
            stdout.push(chunk);
            fs.appendFileSync(outputPath, chunk);
            if (!jsonOutput) process.stdout.write(chunk);
        });
        child.stderr.on('data', (chunk) => {
            stderr.push(chunk);
            fs.appendFileSync(stderrPath, chunk);
            process.stderr.write(chunk);
        });
        child.on('error', (error) => { spawnError = error.message; });
        child.on('close', (code, signal) => {
            clearTimeout(timer);
            if (killTimer) clearTimeout(killTimer);
            const result = {
                command,
                npmExitCode: code,
                signal,
                timedOut,
                spawnError,
                startedAt,
                durationMs: Date.now() - startedMs,
                stdoutLog: `logs/${outputName}`,
                stderrLog: `logs/${stderrName}`
            };
            fs.writeFileSync(path.join(logDirectory, `${name}.exit-code.txt`), `${code === null ? 'NO_EXIT_CODE' : code}\n`);
            writeJson(`${name}.result.json`, result);
            console.log(`\n[exit] ${command}: ${code === null ? 'NO_EXIT_CODE' : code}${signal ? `; signal ${signal}` : ''}`);
            resolve({ ...result, stdout: Buffer.concat(stdout).toString('utf8'), stderr: Buffer.concat(stderr).toString('utf8') });
        });
    });
}

function assertCompleted(result) {
    if (result.spawnError || result.timedOut || result.signal || result.npmExitCode === null) {
        throw new Error(`Command did not complete reliably: ${result.command}; ${result.spawnError || result.signal || 'timeout/no exit code'}.`);
    }
}

function hasInfrastructureError(result, stderrOnly = false) {
    const output = stderrOnly ? result.stderr : `${result.stdout}\n${result.stderr}`;
    return /\b(?:EAI_AGAIN|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|EACCES|EPERM|ENOENT|ENOSPC|EINTEGRITY|EBADENGINE|MODULE_NOT_FOUND)\b|network (?:error|failure)|socket hang up|certificate (?:has expired|verify failed)|unable to (?:get local issuer|verify the first) certificate|is not recognized as an internal or external command|command not found|cannot find module|could not determine executable to run/i.test(output);
}

async function main() {
    const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    if (action === 'install') {
        const result = await execute('npm-install', ['install', '--prefer-offline', '--no-fund', '--no-audit'], 9 * 60 * 1000);
        assertCompleted(result);
        if (result.npmExitCode !== 0) throw new Error(`npm install failed with exit ${result.npmExitCode}; dependency installation must succeed.`);
        saveVerdict('DEPENDENCIES_INSTALLED', 'npm install completed successfully. The separate audit stage performs the security scan.', 0);
        return;
    }

    if (action === 'test' || action === 'coverage') {
        const isTest = action === 'test';
        const result = await execute(isTest ? 'npm-test' : 'npm-coverage', isTest ? ['test'] : ['run', 'coverage'], (isTest ? 4 : 1) * 60 * 1000);
        assertCompleted(result);
        if (result.npmExitCode === 0) {
            saveVerdict('COMMAND_PASSED', `${result.command} exited 0. Inspect its log for what the upstream script actually tests.`, 0);
            return;
        }
        if (hasInfrastructureError(result)) throw new Error(`${result.command} reported an infrastructure/environment error.`);
        const output = `${result.stdout}\n${result.stderr}`;
        const snykAuthenticationRequired = isTest
            && /\bsnyk\s+test\b/i.test(packageJson.scripts && packageJson.scripts.test || '')
            && result.npmExitCode === 2
            && /authentication (?:error|failed|required)|not authenticated|requires authentication|requires an authenticated account|unauthori[sz]ed|SNYK-0005\b/i.test(output);
        if (snykAuthenticationRequired) {
            saveVerdict('NOT_A_PASS', 'The upstream npm test script runs snyk test, which could not authenticate. No successful Snyk test or unit-test result is claimed. The sheet permits continuation.', 10);
        } else if (!isTest && result.npmExitCode === 1 && !(packageJson.scripts && packageJson.scripts.coverage)) {
            saveVerdict('NOT_A_PASS', 'The unmodified upstream package.json has no coverage script. npm run coverage failed; no coverage report was generated. The sheet permits continuation.', 10);
        } else if (result.npmExitCode === 1) {
            saveVerdict('NOT_A_PASS', `${result.command} exited 1. Its actual failure/findings are retained; this is not a passing test or coverage result. The sheet permits continuation.`, 10);
        } else {
            throw new Error(`${result.command} exited ${result.npmExitCode}; this is not an expected test/coverage outcome.`);
        }
        return;
    }

    // Preserve a readable scan for the video and machine-readable scan evidence.
    const textResult = await execute('npm-audit', ['audit', '--audit-level=low'], 150000);
    assertCompleted(textResult);
    const jsonResult = await execute('npm-audit-json', ['audit', '--audit-level=low', '--json'], 150000, true);
    assertCompleted(jsonResult);
    // Audit descriptions can contain networking/error terminology. Check only
    // stderr for infrastructure failures, then validate the real report bodies.
    if ([textResult, jsonResult].some((result) => hasInfrastructureError(result, true)
        || /\bnpm\s+(?:ERR!(?:\s|$)|error\b)|\bnpm\s+warn\s+audit\b|audit endpoint returned an error/i.test(result.stderr))) {
        throw new Error('An npm audit command reported a registry/network/command error on stderr; a later successful request cannot validate the failed scan.');
    }
    let report;
    try {
        report = JSON.parse(jsonResult.stdout.replace(/^\uFEFF/, ''));
    } catch (error) {
        throw new Error(`npm audit did not return valid JSON: ${error.message}`);
    }
    const vulnerabilities = report && report.metadata && report.metadata.vulnerabilities;
    const severities = ['info', 'low', 'moderate', 'high', 'critical'];
    if (report.error || !vulnerabilities || severities.some((severity) => !Number.isInteger(vulnerabilities[severity]) || vulnerabilities[severity] < 0)) {
        throw new Error('npm audit JSON lacks valid vulnerability metadata or contains an API/registry error. A service failure is not vulnerability evidence.');
    }
    const total = severities.reduce((sum, severity) => sum + vulnerabilities[severity], 0);
    if (vulnerabilities.total !== undefined && vulnerabilities.total !== total) {
        throw new Error('npm audit vulnerability counts are inconsistent.');
    }
    const atOrAboveLow = ['low', 'moderate', 'high', 'critical'].reduce((sum, severity) => sum + vulnerabilities[severity], 0);
    const expectedExit = atOrAboveLow > 0 ? 1 : 0;
    const readableReportIsValid = total > 0
        ? /^\s*#\s+npm audit report\b/im.test(textResult.stdout)
        : /\bfound\s+0\s+vulnerabilities\b/i.test(textResult.stdout);
    if (!readableReportIsValid) {
        throw new Error('The readable npm audit output is missing its vulnerability report or clean-scan confirmation; it cannot be presented as a completed security scan.');
    }
    if (textResult.npmExitCode !== expectedExit || jsonResult.npmExitCode !== expectedExit) {
        throw new Error(`npm audit command exits do not match a completed scan (text=${textResult.npmExitCode}, JSON=${jsonResult.npmExitCode}, findings=${total}).`);
    }
    writeJson('audit-summary.json', { vulnerabilities, total, textNpmExitCode: textResult.npmExitCode, jsonNpmExitCode: jsonResult.npmExitCode });
    console.log(`[audit-summary] ${JSON.stringify({ ...vulnerabilities, total })}`);
    saveVerdict(total > 0 ? 'SECURITY_FINDINGS' : 'NO_KNOWN_VULNERABILITIES_REPORTED',
        total > 0
            ? `npm audit completed and reported ${total} vulnerable dependencies (npm exit ${jsonResult.npmExitCode}, threshold low). These are security findings in an intentionally vulnerable application; this is not a clean security result.`
            : 'npm audit completed and reported zero known dependency vulnerabilities at scan time.', 0);
}

main().catch((error) => {
    console.error(`[failure] ${error.stack || error.message}`);
    saveVerdict('INFRASTRUCTURE_OR_COMMAND_FAILURE', error.message, 20);
});
