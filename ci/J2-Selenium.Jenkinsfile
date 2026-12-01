// J2-Selenium — serves J1's build/ with nginx (same config as production) and runs the headless Selenium tests.

pipeline {
    agent { node { label 'built-in'; customWorkspace '/var/lib/jenkins/workspace/mms-shared' } }

    options {
        skipDefaultCheckout()   // reuse J1's checkout so the whole chain uses the same commit
        disableConcurrentBuilds()
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    parameters {
        string(name: 'IMAGE_TAG', defaultValue: '', description: 'Passed from J1-Build')
    }

    environment {
        BASE_URL = 'http://localhost:8787'
        HEADLESS = '1'
        SELENIUM_DELAY = '0.5'
    }

    stages {
        stage('Selenium') {
            steps {
                script {
                    if (!params.IMAGE_TAG) { error 'IMAGE_TAG is empty: start the chain from J1-Build.' }
                }
                sh '''
                    docker rm -f mms-selenium >/dev/null 2>&1 || true
                    docker run -d --name mms-selenium -p 8787:80 \
                        -v "$WORKSPACE/build:/usr/share/nginx/html:ro" \
                        -v "$WORKSPACE/deploy/nginx.conf:/etc/nginx/conf.d/default.conf:ro" \
                        nginx:alpine

                    for i in $(seq 1 30); do
                        curl -fsS -o /dev/null "$BASE_URL/home" && break
                        sleep 2
                    done
                    curl -fsS -o /dev/null "$BASE_URL/home"

                    python3 -m venv .venv
                    .venv/bin/pip install -q -r tests/selenium/requirements.txt
                    .venv/bin/python -m unittest discover -s tests/selenium -p "test_*.py" -v
                '''
            }
            post {
                always {
                    sh 'docker rm -f mms-selenium >/dev/null 2>&1 || true'
                }
            }
        }
    }

    post {
        success {
            build job: 'J3-DockerPush', wait: false,
                parameters: [string(name: 'IMAGE_TAG', value: params.IMAGE_TAG)]
        }
    }
}
