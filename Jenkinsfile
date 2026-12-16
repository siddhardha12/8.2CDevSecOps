// Part 1 Task 2: execute the upstream Node.js Goof npm commands.
// Configure Pipeline script from SCM, branch main, script path Jenkinsfile.
def runNpmAction(String action) {
    def command = "node ci/run-npm.js ${action}"
    def status = isUnix()
        ? sh(script: command, returnStatus: true)
        : bat(script: "@${command}", returnStatus: true)

    if (status == 10) {
        // The sheet allows test/coverage failures to continue. Keep that
        // behavior while visibly recording that these stages did not pass.
        catchError(buildResult: 'SUCCESS', stageResult: 'UNSTABLE') {
            error("NOT_A_PASS: ${action} did not pass. See the command output and archived logs/${action}-result.json.")
        }
    } else if (status != 0) {
        error("${action} failed because the command or scan could not complete reliably (helper exit ${status}). See archived logs.")
    }
}

pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timeout(time: 20, unit: 'MINUTES')
    }

    triggers {
        pollSCM('* * * * *')
    }

    stages {
        stage('Checkout') {
            steps {
                deleteDir()
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                script { runNpmAction('install') }
            }
        }

        stage('Run Tests') {
            steps {
                echo 'Tool: npm test. Upstream maps this to snyk test; this is a security test, not a unit-test suite.'
                script { runNpmAction('test') }
            }
        }

        stage('Generate Coverage Report') {
            steps {
                echo 'Tool: npm run coverage. The unmodified upstream project may not define a coverage script; the actual result is retained.'
                script { runNpmAction('coverage') }
            }
        }

        stage('NPM Audit (Security Scan)') {
            steps {
                echo 'Tool: npm audit. Known vulnerabilities are expected in this intentionally vulnerable demonstration project.'
                script { runNpmAction('audit') }
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'logs/**/*', allowEmptyArchive: true, onlyIfSuccessful: false
        }
    }
}
