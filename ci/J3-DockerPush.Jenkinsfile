// J3-DockerPush — builds the nginx image and pushes <repo>:<IMAGE_TAG> and :latest to Docker Hub.

pipeline {
    agent { node { label 'built-in'; customWorkspace '/var/lib/jenkins/workspace/mms-shared' } }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    parameters {
        string(name: 'IMAGE_TAG', defaultValue: '', description: 'Passed from J2-Selenium')
    }

    environment {
        DOCKERHUB_REPO = 'abrar001/ensf'
        IMAGE = "abrar001/ensf:${params.IMAGE_TAG}"
    }

    stages {
        stage('Docker Push') {
            steps {
                script {
                    if (!params.IMAGE_TAG) { error 'IMAGE_TAG is empty: start the chain from J1-Build.' }
                }
                // Jenkins credential: Docker Hub username + access token
                withCredentials([usernamePassword(credentialsId: '9d39fe60-2b16-4dad-8399-ebc0e04a0308', usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
                    sh '''
                        docker build -t "$IMAGE" -t "$DOCKERHUB_REPO:latest" .
                        echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin
                        docker push "$IMAGE"
                        docker push "$DOCKERHUB_REPO:latest"
                        docker logout
                    '''
                }
            }
        }
    }

    post {
        success {
            build job: 'J4-Terraform', wait: false,
                parameters: [string(name: 'IMAGE_TAG', value: params.IMAGE_TAG)]
        }
    }
}
