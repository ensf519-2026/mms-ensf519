// J7-Kubernetes — installs k3s on the app server and deploys the same image as a
// 3-replica Deployment behind a NodePort Service (:30080). Last job of the chain.

pipeline {
    agent { node { label 'built-in'; customWorkspace '/var/lib/jenkins/workspace/mms-shared' } }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    parameters {
        string(name: 'IMAGE_TAG', defaultValue: '', description: 'Passed from J6-RunContainer')
        string(name: 'APP_SERVER_IP', defaultValue: '', description: 'Passed from J6-RunContainer')
    }

    environment {
        IMAGE = "abrar001/ensf:${params.IMAGE_TAG}"
    }

    stages {
        stage('Kubernetes') {
            steps {
                script {
                    if (!params.IMAGE_TAG || !params.APP_SERVER_IP) { error 'Missing parameters: start the chain from J1-Build.' }
                }
                sh 'printf "[app]\\n%s\\n" "$APP_SERVER_IP" > infra/ansible/inventory.ini'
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
            echo "Docker container: http://${params.APP_SERVER_IP}:8787  |  Kubernetes service: http://${params.APP_SERVER_IP}:30080"
        }
    }
}
