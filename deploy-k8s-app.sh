#!/bin/bash
set -e

# Docker Hub image you pushed in Step 1
IMAGE="ibobbyts/web-project:v1"
APP="web-project"

echo "==> [1/5] Verify cluster connectivity and display node status"
kubectl cluster-info
kubectl get nodes

echo "==> [2/5] Create the application deployment from the Docker Hub image"
if kubectl get deployment "$APP" >/dev/null 2>&1; then
  echo "deployment '$APP' already exists - rolling to $IMAGE"
  kubectl set image deployment/"$APP" "$APP"="$IMAGE"
else
  kubectl create deployment "$APP" --image="$IMAGE"
fi

echo "==> [3/5] Expose the deployment externally as a NodePort service on port 80"
if kubectl get service "$APP" >/dev/null 2>&1; then
  echo "service '$APP' already exists - keeping current NodePort"
else
  kubectl expose deployment "$APP" --type=NodePort --port=80 --target-port=80
fi

echo "==> [4/5] Scale the deployment to 3 replicas"
kubectl scale deployment "$APP" --replicas=3

echo "==> [5/5] Execution verification"
kubectl get pods -o wide
kubectl get deployments
kubectl get services

NODEPORT=$(kubectl get service "$APP" -o jsonpath='{.spec.ports[0].nodePort}')
echo "==> NodePort: $NODEPORT  ->  http://<ansible-node2-public-ip>:$NODEPORT"
