"""Private AWS settings are supplied at deploy time. No PR code runs here."""
import json
import os
import re
import time
from urllib.request import Request, urlopen

import boto3
from botocore.config import Config

from reviewer import review
from rules import addition, catalog

ENV = os.environ
KEY = "campaigns/presets.json"
STATES = {
    "clear": "Review complete · maintainer decision required before merge",
    "findings": "Verified findings · review inline feedback and push a correction",
    "partial": "Partial coverage · needs manual review",
    "checking": "Review complete · waiting for the exact build",
    "stopped": "Delivery paused · check CI and the current base before continuing",
    "live": "Merged · deployed · production checks passed",
    "released": "Production verified · source released",
    "release_pending": "Production verified · check the Release job before retrying publication",
    "rolled_back": "Production check failed · previous catalog restored",
    "unhealthy": "Health check failed · check the release",
    "healthy": "Production health restored",
}


def ask(system, source, *, verify=False):
    item = {"type": "integer"} if verify else {
        "type": "object", "additionalProperties": False,
        "properties": {"file": {"type": "integer"}, "line": {"type": "integer"}, "reason": {"type": "string"}},
        "required": ["file", "line", "reason"],
    }
    schema = {"type": "object", "additionalProperties": False, "required": ["results"],
              "properties": {"results": {"type": "array", "items": item}}}
    output = {"textFormat": {"type": "json_schema", "structure": {
        "jsonSchema": {"name": "review", "schema": json.dumps(schema)}}}}
    client = boto3.client("bedrock-runtime", config=Config(read_timeout=110, retries={"max_attempts": 0}))
    response = client.converse(modelId=ENV["MODEL"], system=[{"text": system}],
                               messages=[{"role": "user", "content": [{"text": source}]}],
                               inferenceConfig={"maxTokens": 1500}, outputConfig=output)
    if response["stopReason"] != "end_turn":
        raise ValueError("Incomplete review")
    text = response["output"]["message"]["content"][0]["text"].strip()
    return json.loads(text)["results"]


def slack(method, token, **params):
    req = Request("https://slack.com/api/" + method, data=json.dumps(params).encode(),
                  headers={"Authorization": "Bearer " + token, "Content-Type": "application/json; charset=utf-8"})
    with urlopen(req, timeout=7) as resp:
        data = json.load(resp)
    if not data.get("ok"):
        raise RuntimeError("Slack delivery failed")
    return data


def notify(state, number=0, sha="", version=""):
    ssm = boto3.client("ssm")
    key = ENV["PREFIX"] + "/" + str(number)
    try:
        last = json.loads(ssm.get_parameter(Name=key)["Parameter"]["Value"])
    except ssm.exceptions.ParameterNotFound:
        last = {}
    previous = last.get("state") if last.get("sha") == sha else None
    if previous == state or number and previous in ("rolled_back", "released"):
        return
    if state in ("released", "release_pending"):
        if previous not in ("live", "release_pending"):
            raise ValueError("No matching live verification")
    elif previous in ("live", "release_pending"):
        return
    if state == "healthy" and not last:
        return
    token = json.loads(boto3.client("secretsmanager").get_secret_value(
        SecretId=ENV["SLACK_SECRET"])["SecretString"])["SLACK_BOT_TOKEN"]
    who = slack("auth.test", token)
    if (who["team_id"], who["user_id"]) != (ENV["TEAM"], ENV["BOT"]):
        raise ValueError("Unexpected Slack installation")
    url = "https://github.com/" + ENV["REPOSITORY"]
    title = f"<{url}/pull/{number}|PR #{number}>   ·   `{sha[:8]}`" if number else "Production monitor"
    text = f"*URL Shortener*    {title}\n{STATES[state]}"
    if state == "released":
        text += f"   <{url}/releases/tag/{version}|{version}>"
    elif state == "stopped":
        text += f"   <{url}/pull/{number}/checks|Open checks>"
    post = dict(channel=ENV["CHANNEL"], text=text, unfurl_links=False, unfurl_media=False)
    if last.get("ts") and number:
        response = slack("chat.update", token, ts=last["ts"], **post)
    else:
        response = slack("chat.postMessage", token, thread_ts=ENV["THREAD"], **post)
    value = dict(state=state, ts=response["ts"], sha=sha)
    ssm.put_parameter(Name=key, Value=json.dumps(value), Type="String", Overwrite=True)


def probe(expected=None):
    try:
        with urlopen(ENV["SITE"] + "/campaigns/index.html", timeout=6) as page:
            if b'id="campaign-form"' not in page.read(65000):
                return False
        with urlopen(ENV["SITE"] + "/" + KEY, timeout=6) as data:
            actual = catalog(data.read(8193))
        return expected is None or actual == expected
    except Exception:
        return False


def publish(event):
    old, new = event["old"], event["new"]
    if not addition(old, new) or not re.fullmatch("[0-9a-f]{40}", event["commit"]):
        raise ValueError("Unsafe change")
    s3 = boto3.client("s3")
    key = dict(Bucket=ENV["BUCKET"], Key=KEY)
    current = s3.get_object(**key)
    original = current["Body"].read(8193)
    if catalog(original) != catalog(old):
        raise RuntimeError("Deployment baseline changed")
    options = dict(**key, ContentType="application/json", CacheControl="no-cache, max-age=0")
    written = s3.put_object(**options, Body=new.encode(), IfMatch=current["ETag"])
    for pause in (2, 4, 7):
        time.sleep(pause)
        if probe(catalog(new)):
            notify("live", event["number"], event["sha"])
            return True
    s3.put_object(**options, Body=original, IfMatch=written["ETag"])
    time.sleep(2)
    notify("rolled_back" if probe(catalog(old)) else "unhealthy", event["number"], event["sha"])
    return False


def handler(event, context):
    action = event.get("action")
    if event.get("source") == "aws.events":
        notify("healthy" if probe() else "unhealthy")
        return {}
    if (type(event.get("number")) is not int or event["number"] <= 0 or
            not re.fullmatch("[0-9a-f]{40}", event["sha"])):
        raise ValueError("Bad request")
    if action == "review":
        if not event["files"] or len(json.dumps(event)) > 95000:
            raise ValueError("Oversize review")
        return {"comments": review(event["files"], event["policy"], ask)}
    if action == "publish":
        return {"healthy": publish(event)}
    if action == "status" and event["state"] in {
        "checking", "findings", "partial", "clear", "stopped", "released", "release_pending"
    }:
        version = event.get("version", "")
        if event["state"] == "released" and not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", version):
            raise ValueError("Invalid release version")
        notify(event["state"], event["number"], event["sha"], version)
        return {}
    raise ValueError("Unknown operation")
