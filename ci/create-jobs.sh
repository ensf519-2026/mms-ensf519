#!/usr/bin/env bash
# Creates (or updates) the 7 chained Jenkins jobs J1-Build ... J7-Kubernetes and a
# "MMS-CICD" list view showing them. Each job reads its Jenkinsfile from ci/ in the repo.
#
# Usage (from Git Bash, macOS/Linux, or the Jenkins server itself):
#   JENKINS_URL=http://<jenkins-host>:8080 JENKINS_USER=<admin-user> JENKINS_TOKEN=<api-token> \
#     bash ci/create-jobs.sh
#
# Create the API token in Jenkins: your user (top right) -> Security -> API Token -> Add new Token.
set -euo pipefail

: "${JENKINS_URL:?set JENKINS_URL, e.g. http://52.91.93.41:8080}"
: "${JENKINS_USER:?set JENKINS_USER to your Jenkins admin username}"
: "${JENKINS_TOKEN:?set JENKINS_TOKEN to a Jenkins API token}"
REPO_URL="${REPO_URL:-https://github.com/ensf519-2026/mms-ensf519.git}"
BRANCH="${BRANCH:-main}"
JENKINS_URL="${JENKINS_URL%/}"

cd "$(dirname "$0")"
AUTH=(-u "$JENKINS_USER:$JENKINS_TOKEN")
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# name | parameters passed in from the previous job
JOBS=(
  "J1-Build|"
  "J2-Selenium|IMAGE_TAG"
  "J3-DockerPush|IMAGE_TAG"
  "J4-Terraform|IMAGE_TAG"
  "J5-Ansible|IMAGE_TAG APP_SERVER_IP"
  "J6-RunContainer|IMAGE_TAG APP_SERVER_IP"
  "J7-Kubernetes|IMAGE_TAG APP_SERVER_IP"
)

job_xml() {
  local name="$1" params="$2" props=""
  if [ -n "$params" ]; then
    props+="<hudson.model.ParametersDefinitionProperty><parameterDefinitions>"
    for p in $params; do
      props+="<hudson.model.StringParameterDefinition><name>$p</name><description>Passed from the previous job</description><defaultValue></defaultValue><trim>true</trim></hudson.model.StringParameterDefinition>"
    done
    props+="</parameterDefinitions></hudson.model.ParametersDefinitionProperty>"
  fi
  if [ "$name" = "J1-Build" ]; then
    props+="<org.jenkinsci.plugins.workflow.job.properties.PipelineTriggersJobProperty><triggers><com.cloudbees.jenkins.GitHubPushTrigger plugin=\"github\"><spec></spec></com.cloudbees.jenkins.GitHubPushTrigger></triggers></org.jenkinsci.plugins.workflow.job.properties.PipelineTriggersJobProperty>"
  fi
  cat <<EOF
<?xml version='1.1' encoding='UTF-8'?>
<flow-definition plugin="workflow-job">
  <description>MMS CI/CD chain: $name (Jenkinsfile: ci/$name.Jenkinsfile)</description>
  <keepDependencies>false</keepDependencies>
  <properties>
    <com.coravy.hudson.plugins.github.GithubProjectProperty plugin="github"><projectUrl>${REPO_URL%.git}/</projectUrl></com.coravy.hudson.plugins.github.GithubProjectProperty>
    $props
  </properties>
  <definition class="org.jenkinsci.plugins.workflow.cps.CpsScmFlowDefinition" plugin="workflow-cps">
    <scm class="hudson.plugins.git.GitSCM" plugin="git">
      <configVersion>2</configVersion>
      <userRemoteConfigs><hudson.plugins.git.UserRemoteConfig><url>$REPO_URL</url></hudson.plugins.git.UserRemoteConfig></userRemoteConfigs>
      <branches><hudson.plugins.git.BranchSpec><name>*/$BRANCH</name></hudson.plugins.git.BranchSpec></branches>
      <doGenerateSubmoduleConfigurations>false</doGenerateSubmoduleConfigurations>
      <submoduleCfg class="empty-list"/>
      <extensions/>
    </scm>
    <scriptPath>ci/$name.Jenkinsfile</scriptPath>
    <lightweight>true</lightweight>
  </definition>
  <triggers/>
  <disabled>false</disabled>
</flow-definition>
EOF
}

COOKIES="$TMP/cookies"
http_code() { curl -s -o /dev/null -w '%{http_code}' -b "$COOKIES" -c "$COOKIES" "${AUTH[@]}" "${CRUMB[@]}" "$@"; }

echo "Checking Jenkins login..."
CRUMB=()
code=$(http_code "$JENKINS_URL/api/json")
[ "$code" = 200 ] || { echo "Login failed (HTTP $code). Check JENKINS_URL, JENKINS_USER and JENKINS_TOKEN."; exit 1; }

# CSRF crumb (not needed with an API token, but harmless and required in some setups).
crumb=$(curl -s -b "$COOKIES" -c "$COOKIES" "${AUTH[@]}" "$JENKINS_URL/crumbIssuer/api/xml?xpath=concat(//crumbRequestField,%22:%22,//crumb)" || true)
case "$crumb" in *:*) CRUMB=(-H "$crumb") ;; esac

echo "Validating Jenkinsfiles..."
for entry in "${JOBS[@]}"; do
  name="${entry%%|*}"
  out=$(curl -s -b "$COOKIES" -c "$COOKIES" "${AUTH[@]}" "${CRUMB[@]}" -X POST -F "jenkinsfile=<$name.Jenkinsfile" "$JENKINS_URL/pipeline-model-converter/validate")
  if ! grep -q "successfully validated" <<<"$out"; then
    echo "  $name: INVALID"; echo "$out"; exit 1
  fi
  echo "  $name: ok"
done

echo "Creating/updating jobs..."
for entry in "${JOBS[@]}"; do
  name="${entry%%|*}"; params="${entry#*|}"
  job_xml "$name" "$params" > "$TMP/$name.xml"
  if [ "$(http_code "$JENKINS_URL/job/$name/config.xml")" = 200 ]; then
    code=$(http_code -X POST -H "Content-Type: application/xml" --data-binary "@$TMP/$name.xml" "$JENKINS_URL/job/$name/config.xml")
    action=updated
  else
    code=$(http_code -X POST -H "Content-Type: application/xml" --data-binary "@$TMP/$name.xml" "$JENKINS_URL/createItem?name=$name")
    action=created
  fi
  [ "$code" = 200 ] || { echo "  $name: failed (HTTP $code)"; exit 1; }
  echo "  $name: $action"
done

VIEW=MMS-CICD
if [ "$(http_code "$JENKINS_URL/view/$VIEW/api/json")" != 200 ]; then
  cat > "$TMP/view.xml" <<'EOF'
<hudson.model.ListView>
  <name>MMS-CICD</name>
  <filterExecutors>false</filterExecutors>
  <filterQueue>false</filterQueue>
  <properties class="hudson.model.View$PropertyList"/>
  <jobNames><comparator class="hudson.util.CaseInsensitiveComparator"/></jobNames>
  <jobFilters/>
  <columns>
    <hudson.views.StatusColumn/>
    <hudson.views.WeatherColumn/>
    <hudson.views.JobColumn/>
    <hudson.views.LastSuccessColumn/>
    <hudson.views.LastFailureColumn/>
    <hudson.views.LastDurationColumn/>
    <hudson.views.BuildButtonColumn/>
  </columns>
  <includeRegex>J[1-7]-.*</includeRegex>
  <recurse>false</recurse>
</hudson.model.ListView>
EOF
  code=$(http_code -X POST -H "Content-Type: application/xml" --data-binary "@$TMP/view.xml" "$JENKINS_URL/createView?name=$VIEW")
  [ "$code" = 200 ] && echo "View $VIEW: created" || echo "View $VIEW: could not create (HTTP $code); jobs are still fine"
else
  echo "View $VIEW: already exists"
fi

echo
echo "Done. Open $JENKINS_URL/view/$VIEW/ and click the build button on J1-Build once,"
echo "so Jenkins registers the GitHub push trigger. After that every push to $BRANCH runs J1 -> J7."
