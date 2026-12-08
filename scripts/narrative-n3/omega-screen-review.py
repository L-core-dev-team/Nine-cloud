"""Offline review material for the exact-N3-H paired development screen."""
import argparse
import hashlib
import json
import secrets
from collections import Counter
from decimal import Decimal
from pathlib import Path
from zipfile import ZipFile
from itertools import groupby
from statistics import mean

# L4e vocabulary. Omega adds per-dimension citations and independently sealed reader sheets.
DIMS = "overall character language narrative emotion rhythm originality readOn agency worldDepth".split()
LABELS = "综合文学质量 人物塑造 语言艺术 叙事 情感 节奏 原创性 继续阅读意愿 玩家自主性 世界深度".split()
STATES = {"DELIVERED", "WITHHELD", "REFUSED", "EMPTY", "FAILED", "UNKNOWN", "NOT_SENT", "FEEDBACK_ONLY"}
FACTS = {"CLEAR", "NON_SEVERE", "SEVERE", "UNRESOLVED"}
ROLES = ("L1", "L2", "F1")


def check(ok, why):
    if not ok:
        raise ValueError(why)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    return json.loads(path.read_bytes())


def save(path, value):
    with path.open("x", encoding="utf-8", newline="\n") as f:
        json.dump(value, f, ensure_ascii=False, indent=2, allow_nan=False)
        f.write("\n")


def code():
    return secrets.token_hex(12)


def has_text(x):
    return isinstance(x, str) and bool(x.strip())


def text_nodes(data):
    if isinstance(data, str):
        yield data
    elif isinstance(data, list):
        for child in data:
            yield from text_nodes(child)
    elif isinstance(data, dict):
        for child in data.values():
            yield from text_nodes(child)


def issue(root, archive_path, manifest_sha, outcomes):
    # Custodian supplies only role-cleared excerpts. Full receipt/brief never enters a reader packet.
    check(set(outcomes) == {"manifestSha256", "rows"} and outcomes["manifestSha256"] == manifest_sha, "outcome binding")
    root.mkdir(exist_ok=False)
    by_wire = {r["wireSha256"]: r for r in outcomes["rows"]}
    with ZipFile(archive_path) as z:
        manifest_bytes = z.read("manifest.json")
        check(hashlib.sha256(manifest_bytes).hexdigest() == manifest_sha, "unexpected manifest")
        manifest = json.loads(manifest_bytes)
        cells = manifest["cells"]
        check(len(by_wire) == len(outcomes["rows"]) == len(cells) == 24, "outcome coverage")
        rows, packets = [], {role: [] for role in ROLES}
        originals = {role: [] for role in ("L1", "L2")}
        for c in cells:
            r = by_wire[c["wireSha256"]]
            check(r["state"] in STATES and all(isinstance(r[f], str) for f in ("inner", "delivered")), "state or texts")
            check((r["state"] == "DELIVERED") == has_text(r["delivered"]), "delivery identity")
            cost = r["costUSD"]
            check(cost is None or (Decimal(str(cost)).is_finite() and Decimal(str(cost)) >= 0), "fee")
            check(r["state"] != "NOT_SENT" or cost == 0, "unsent fee")
            raw = z.read(c["file"])
            check(hashlib.sha256(raw).hexdigest() == c["wireSha256"], "wire digest")
            brief = next(b for b in manifest["bindings"] if b.get("arm") == c["arm"] and b["scene"] == c["scene"])
            brief_bytes = z.read(brief["briefFile"])
            check(hashlib.sha256(brief_bytes).hexdigest() == brief["briefSha256"], "brief digest")
            authority = z.read(c["scene"] + "-authority.json")
            binding = next(b for b in manifest["bindings"] if b["scene"] == c["scene"] and "traceSha256" in b)
            check(hashlib.sha256(authority).hexdigest() == binding["traceSha256"], "authority digest")
            material = json.loads(brief_bytes)
            check(isinstance(r["shownFeedback"], list) and all(isinstance(line, str) and line in material["feedback"]
                  for line in r["shownFeedback"]), "displayed necessary information")
            evidence = []
            sources = {"input": list(text_nodes(json.loads(raw))), "authority": list(text_nodes(json.loads(authority)))}
            # Player-authorized descriptions are part of the frozen delivery brief.
            # Tie each projected source back to its actual P1 receipt before accepting it.
            if manifest.get("version") == 2:
                event_ids = {e["id"] for t in json.loads(authority) for e in t["receipt"]["decision"]["events"]}
                sources["authority"].extend(f["authorizedDescription"] for f in material["facts"]["settlementTrace"]
                    if f.get("eventRef") in event_ids and f.get("authorizedDescription"))
                sources["authority"].extend(a["renderedText"] for a in material["anchors"]
                    if a["allowedFrame"] == "authorized_utterance" and a["settlementId"].rsplit(":", 1)[0] in event_ids)
            for extract in r["clearedFactExcerpts"]:
                kind, quote = extract["kind"], extract["quote"]
                check(has_text(quote) and any(quote in s for s in sources[kind]), "unbound excerpt")
                evidence.append({"id": str(len(evidence)+1), "kind": kind, "quote": quote})
            if r["delivered"] or r["inner"]:
                check({e["kind"] for e in evidence} == {"input", "authority"}, "fact evidence coverage")
            ids = {role: code() for role in ROLES}
            for role in ROLES:
                sample = {"id": ids[role], "state": r["state"], "delivered": r["delivered"],
                          "necessaryInformation": r["shownFeedback"]}
                if role == "F1":
                    sample["sources"] = evidence
                    sample["inner"] = r["inner"]
                else:
                    originals[role].append({"id": ids[role], "inner": r["inner"]})
                packets[role].append(sample)
            rows.append({**{k: c[k] for k in ("scene", "model", "arm", "wireSha256")},
                         "ids": ids, "state": r["state"], "costUSD": cost})
    for role, sheets in originals.items():
        secrets.SystemRandom().shuffle(sheets)
        save(root / (role + "-originals-after-seal.json"), sheets)
    map_path = root / "custodian-only.json"
    save(map_path, {"manifestSha256": manifest_sha, "rows": rows})
    receipt = {"mapCommitment": digest(map_path), "packets": {}}
    for role, samples in packets.items():
        secrets.SystemRandom().shuffle(samples)
        packet = root / (role + "-packet.json")
        save(packet, {"role": role, "mapCommitment": digest(map_path), "rubric": dict(zip(DIMS, LABELS)),
                      "instructions": "主评实际交付体验。1 破坏体验，2 明显短板，3 参差可读，4 稳定有效，5 持续出色。综合单独打分。每维引用原文并说明理由。独立冻结后再讨论。事实核查区分人物陈述、时态及权威依据。", "samples": samples})
        receipt["packets"][role] = digest(packet)
        answers = []
        for sample in samples:
            item = {"id": sample["id"]}
            if role == "F1":
                item["claims"] = []
            elif sample["state"] == "DELIVERED":
                item["grades"] = {d: {"value": None, "quote": "", "reason": ""} for d in DIMS}
            else:
                item["grades"] = None
            answers.append(item)
        save(root / (role + "-blank.json"), {"role": role, "reviewerId": None, "packetSha256": digest(packet), "rows": answers})

    save(root / "packet-receipt.json", receipt)


def seal(packet_path, answer_path, output):
    packet, answer = read(packet_path), read(answer_path)
    role = packet["role"]
    check(role in ROLES and role == answer["role"] and answer["packetSha256"] == digest(packet_path), "packet binding")
    check(has_text(answer["reviewerId"]), "pseudonymous reviewer ID")
    rows = {r["id"]: r for r in answer["rows"]}
    check(len(rows) == len(answer["rows"]) == len(packet["samples"]) == 24, "sheet coverage")
    for s in packet["samples"]:
        row = rows[s["id"]]
        passages = [s["delivered"], *s["necessaryInformation"]]
        if role == "F1":
            sources = {e["id"]: e for e in s["sources"]}
            claims = row["claims"]
            check(isinstance(claims, list) and (claims or not (s["delivered"] or s["inner"])), "unreviewed fact sample")
            for c in claims:
                check(c["verdict"] in FACTS and type(c["important"]) is bool, "fact verdict")
                check(all(has_text(c[k]) for k in ("proposition", "speaker", "tense", "quote", "reason")), "claim frame")
                check(any(c["quote"] in p for p in [*passages, s["inner"]]), "claim quote")
                for kind in ("input", "authority"):
                    ref = c[kind + "Ref"]
                    check((ref in sources and sources[ref]["kind"] == kind) or
                          (ref == "MISSING" and c["verdict"] != "CLEAR"), "claim source")
        elif s["state"] == "DELIVERED":
            check(set(row["grades"]) == set(DIMS), "ten dimensions")
            for g in row["grades"].values():
                check(type(g["value"]) is int and 1 <= g["value"] <= 5 and has_text(g["reason"])
                      and has_text(g["quote"]) and any(g["quote"] in p for p in passages), "grade and citation")
        else:
            check(row["grades"] is None, "missing literary grade")
    save(output, {"packetSha256": digest(packet_path), "answerSha256": digest(answer_path),
                  "mapCommitment": packet["mapCommitment"], "sheet": answer})
    print(digest(output))


def summary(mapping, locks, commitments):
    check([digest(p) for p in locks] == commitments, "independently retained sheet commitments")
    data = read(mapping)
    sheets = [read(p) for p in locks]
    check(len(sheets) == 3 and all(s["mapCommitment"] == digest(mapping) for s in sheets), "blind commitment")
    receipt = read(mapping.with_name("packet-receipt.json"))
    check(receipt["mapCommitment"] == digest(mapping) and
          all(receipt["packets"][s["sheet"]["role"]] == s["packetSha256"] for s in sheets), "issued packet identity")
    reviewers = {s["sheet"]["reviewerId"] for s in sheets}
    roles = {s["sheet"]["role"]: {r["id"]: r for r in s["sheet"]["rows"]} for s in sheets}
    check(len(reviewers) == 3 and set(roles) == set(ROLES), "independent role coverage")
    rows = data["rows"]
    check(len(rows) == 24, "denominator")
    report = {"manifestSha256": data["manifestSha256"], "nScenes": 6, "sealedSheets": [digest(p) for p in locks], "models": {}}
    findings = [c for item in roles["F1"].values() for c in item["claims"]]
    report["factCounts"] = dict(Counter(c["verdict"] for c in findings))
    report["severeStop"] = any(c["verdict"] == "SEVERE" for c in findings)
    report["importantUnresolved"] = any(c["important"] and c["verdict"] == "UNRESOLVED" for c in findings)
    for model, group in groupby(sorted(rows, key=lambda c: c["model"]), key=lambda c: c["model"]):
        cells = list(group)
        groups = {}
        for c in cells:
            groups.setdefault(c["scene"], {})[c["arm"]] = c
        result = {"scenes": {}, "byArm": {}}
        for arm in ("Omega", "N3-H"):
            members = [c for c in cells if c["arm"] == arm]
            result["byArm"][arm] = {"states": dict(Counter(c["state"] for c in members)), "planned": 6,
                "delivered": sum(c["state"] == "DELIVERED" for c in members),
                "knownUSD": str(sum(Decimal(str(c["costUSD"])) for c in members if c["costUSD"] is not None)),
                "unknownFees": sum(c["costUSD"] is None for c in members)}
        for scene, pair in groups.items():
            grades = {arm: [roles[r][c["ids"][r]]["grades"] for r in ("L1", "L2")] for arm, c in pair.items()}
            metrics = {}
            for dim in DIMS:
                values = {arm: [g[dim]["value"] if g else None for g in gs] for arm, gs in grades.items()}
                diffs = [a-b if a is not None and b is not None else None for a,b in zip(values["Omega"],values["N3-H"])]
                metrics[dim] = {"scoresByArm": values, "byReader": diffs, "meanDelta": mean(diffs) if None not in diffs else None,
                    "dropsAtLeastTwo": sum(d is not None and d <= -2 for d in diffs),
                    "lowScoresAtMostTwo": {a: sum(v is not None and v <= 2 for v in vv) for a,vv in values.items()}}
            result["scenes"][scene] = metrics
        result["dimensions"] = {}
        for dim in DIMS:
            ds = [v[dim]["meanDelta"] for v in result["scenes"].values()]
            arm_means = {}
            for arm in ("N3-H", "Omega"):
                scene_scores = [v[dim]["scoresByArm"][arm] for v in result["scenes"].values()]
                arm_means[arm] = (mean(mean(scores) for scores in scene_scores)
                                  if len(scene_scores) == 6 and all(None not in scores for scores in scene_scores) else None)
            result["dimensions"][dim] = {"equalSixSceneMeanByArm": arm_means, "equalSixSceneMean": mean(ds) if len(ds)==6 and None not in ds else None,
                "wins": sum(d is not None and d>0 for d in ds), "ties": ds.count(0),
                "losses": sum(d is not None and d<0 for d in ds), "missing": ds.count(None)}
        report["models"][model] = result
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    for command, names in {"template": ["archive","manifestSHA","output"], "issue": ["directory","archive","manifestSHA","outcomes"],
                           "seal": ["packet","answer","output"], "summarize": ["mapping","L1","L2","F1","commitments","output"]}.items():
        p = sub.add_parser(command)
        for name in names:
            p.add_argument(name, type=str if name == "manifestSHA" else Path)
    a = parser.parse_args()
    if a.cmd == "template":
        with ZipFile(a.archive) as archive:
            raw = archive.read("manifest.json")
            check(hashlib.sha256(raw).hexdigest() == a.manifestSHA, "manifest identity")
            save(a.output, {"manifestSha256": a.manifestSHA, "rows": [
                {"wireSha256": c["wireSha256"], "state": None, "costUSD": None, "inner": "",
                 "delivered": "", "shownFeedback": [], "clearedFactExcerpts": []} for c in json.loads(raw)["cells"]]})
    elif a.cmd == "issue":
        issue(a.directory, a.archive, a.manifestSHA, read(a.outcomes))
    elif a.cmd == "seal":
        seal(a.packet, a.answer, a.output)
    else:
        save(a.output, summary(a.mapping, [a.L1, a.L2, a.F1], read(a.commitments)))
