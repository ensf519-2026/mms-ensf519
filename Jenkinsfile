// CI/CD pipeline: build -> Selenium -> Docker Hub -> Terraform -> Ansible (Docker + k3s).
// Triggered by a GitHub webhook on pushes to main (http://<jenkins-host>:8080/github-webhook/).
//
// Jenkins credentials expected (Manage Jenkins -> Credentials):
//   9d39fe60-...  (dockerhub) Username/password (or access token) for Docker Hub
//   f3da5a98-...  (app-server-ssh) SSH private key for user "ubuntu" matching the AWS key pair below
//   26c57421-...  (aws) AWS access key (Username = access key ID, Password = secret).
//                    Not needed if the Jenkins EC2 has an IAM role; then remove the
//                    withCredentials block in the Terraform stage.

pipeline {
    agent any

    triggers {
        githubPush()
    }

    options {
        disableConcurrentBuilds()
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    parameters {
        string(name: 'DOCKERHUB_REPO', defaultValue: 'abrar001/ensf', description: 'Docker Hub repository (user/name)')
        string(name: 'AWS_REGION', defaultValue: 'us-east-1', description: 'AWS region for the app server')
        string(name: 'AWS_KEY_NAME', defaultValue: 'ENSF 519', description: 'Existing EC2 key pair name for the app server')
    }

    environment {
        IMAGE_TAG = "${env.BUILD_NUMBER}"
        IMAGE = "${params.DOCKERHUB_REPO}:${env.BUILD_NUMBER}"
        CI = 'true'
        // Terraform state lives outside the workspace so every build reuses the same app server.
        TF_STATE_DIR = "${env.JENKINS_HOME}/terraform-state/mms-ensf519"
    }

    stages {
        stage('Build') {
            steps {
                sh '''
                    bun install
                    bun run build
                '''
            }
        }

        stage('Selenium') {
            environment {
                BASE_URL = 'http://localhost:8787'
                HEADLESS = '1'
                SELENIUM_DELAY = '0.5'
            }
            steps {
                sh '''
                    # Serve the prerendered build/ exactly as production does (nginx + deploy/nginx.conf).
                    docker rm -f "mms-selenium-$BUILD_NUMBER" >/dev/null 2>&1 || true
                    docker run -d --name "mms-selenium-$BUILD_NUMBER" -p 8787:80 \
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
                    sh 'docker rm -f "mms-selenium-$BUILD_NUMBER" >/dev/null 2>&1 || true'
                }
            }
        }

        stage('Docker Push') {
            steps {
                withCredentials([usernamePassword(credentialsId: '9d39fe60-2b16-4dad-8399-ebc0e04a0308', usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
                    sh '''
                        docker build -t "$IMAGE" -t "${DOCKERHUB_REPO}:latest" .
                        echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin
                        docker push "$IMAGE"
                        docker push "${DOCKERHUB_REPO}:latest"
                        docker logout
                    '''
                }
            }
        }

        stage('Terraform') {
            steps {
                dir('infra/terraform') {
                    withCredentials([usernamePassword(credentialsId: '26c57421-9a40-4dc4-b473-d1a9036f646d', usernameVariable: 'AWS_ACCESS_KEY_ID', passwordVariable: 'AWS_SECRET_ACCESS_KEY')]) {
                        sh '''
                            mkdir -p "$TF_STATE_DIR"
                            terraform init -input=false -backend-config="path=$TF_STATE_DIR/terraform.tfstate"
                            terraform apply -input=false -auto-approve \
                                -var "region=$AWS_REGION" \
                                -var "key_name=$AWS_KEY_NAME"
                        '''
                        script {
                            env.APP_SERVER_IP = sh(script: 'terraform output -raw app_server_ip', returnStdout: true).trim()
                        }
                    }
                }
                echo "App server IP: ${env.APP_SERVER_IP}"
            }
        }

        stage('Ansible') {
            steps {
                sh '''
                    printf '[app]\\n%s\\n' "$APP_SERVER_IP" > infra/ansible/inventory.ini
                    for i in $(seq 1 30); do
                        nc -z -w 5 "$APP_SERVER_IP" 22 && break
                        sleep 5
                    done
                '''
                sshagent(credentials: ['f3da5a98-cc99-4014-bce8-ac047eb574cc']) {
                    dir('infra/ansible') {
                        sh 'ansible-playbook -i inventory.ini site.yml --tags docker'
                    }
                }
            }
        }

        stage('Run Container') {
            steps {
                sshagent(credentials: ['f3da5a98-cc99-4014-bce8-ac047eb574cc']) {
                    dir('infra/ansible') {
                        sh 'ansible-playbook -i inventory.ini site.yml --tags container -e "image=$IMAGE"'
                    }
                }
            }
        }

        stage('Kubernetes') {
            steps {
                sshagent(credentials: ['f3da5a98-cc99-4014-bce8-ac047eb574cc']) {
                    dir('infra/ansible') {
                        sh 'ansible-playbook -i inventory.ini site.yml --tags k8s -e "image=$IMAGE"'
                    }
                }
                sh '''
                    for i in $(seq 1 30); do
                        curl -fsS -o /dev/null "http://$APP_SERVER_IP:30080/home" && break
                        sleep 5
                    done
                    curl -fsS -o /dev/null "http://$APP_SERVER_IP:30080/home"
                    curl -fsS -o /dev/null "http://$APP_SERVER_IP:8787/home"
                '''
            }
        }
    }

    post {
        success {
            echo "Docker container: http://${env.APP_SERVER_IP}:8787  |  Kubernetes service: http://${env.APP_SERVER_IP}:30080"
        }
    }
}
