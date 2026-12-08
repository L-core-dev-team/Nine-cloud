"""Synthetic offline rehearsal; creates no real screen responses or reader judgments."""
import contextlib
import hashlib
import io
import json
import runpy
import tempfile
from pathlib import Path
from zipfile import ZipFile

r = runpy.run_path(str(Path(__file__).with_name("omega-screen-review.py")))
sha = lambda value: hashlib.sha256(value).hexdigest()
dump = lambda x: json.dumps(x).encode()
with tempfile.TemporaryDirectory() as tmp:
    base = Path(tmp)
    archive = base / "synthetic.zip"
    cells, bindings, outcomes = [], [], []
    with ZipFile(archive, "x") as z:
        for i in range(6):
            scene = "synthetic-" + str(i)
            trace = dump(["source"])
            z.writestr(scene + "-authority.json", trace)
            bindings.append({"scene": scene, "traceSha256": sha(trace)})
            for arm in ("N3-H", "Omega"):
                brief_file = scene + arm
                brief = dump({"feedback": ["feedback"]})
                z.writestr(brief_file, brief)
                bindings.append({"arm": arm, "scene": scene, "briefFile": brief_file, "briefSha256": sha(brief)})
                for model in ("synthetic-a", "synthetic-b"):
                    filename = scene + arm + model
                    wire = dump({"text": "input", "marker": filename})
                    z.writestr(filename, wire)
                    cells.append(dict(arm=arm, model=model, scene=scene, file=filename, wireSha256=sha(wire)))
                    unknown = i == 0 and arm == "Omega" and model == "synthetic-a"
                    outcomes.append(dict(wireSha256=sha(wire), state="UNKNOWN" if unknown else "DELIVERED",
                        costUSD=None if unknown else 0, inner="" if unknown else "raw",
                        delivered="" if unknown else "sample", shownFeedback=["feedback"],
                        clearedFactExcerpts=[{"kind": "authority", "quote": "source"}, {"kind": "input", "quote": "input"}]))
        manifest = dump(dict(cells=cells, bindings=bindings))
        z.writestr("manifest.json", manifest)
    out = base / "packets"
    r["issue"](out, archive, sha(manifest), {"manifestSha256": sha(manifest), "rows": outcomes})
    locks = []
    for role in r["ROLES"]:
        packet = out / (role + "-packet.json")
        answer = r["read"](out / (role + "-blank.json"))
        answer["reviewerId"] = "synthetic-" + role
        for sample, row in zip(r["read"](packet)["samples"], answer["rows"]):
            assert sample["id"] == row["id"]
            if role != "F1":
                assert not {"model", "arm", "inner", "wireSha256"}.intersection(sample)
            if sample["state"] == "UNKNOWN":
                continue
            if role == "F1":
                row["claims"] = [dict(proposition="fixture", speaker="narrator", tense="now",quote="sample",
                    reason="synthetic test", important=True, verdict="UNRESOLVED", inputRef="2", authorityRef="1")]
            else:
                for g in row["grades"].values():
                    g.update(value=3, quote="sample", reason="synthetic only")
        answer_path = out / (role + "-filled.json")
        r["save"](answer_path, answer)
        lock = out / (role + "-seal.json")
        with contextlib.redirect_stdout(io.StringIO()):
            r["seal"](packet, answer_path, lock)
        locks.append(lock)
    commitments = [r["digest"](p) for p in locks]
    report = r["summary"](out/"custodian-only.json", locks, commitments)
    a = report["models"]["synthetic-a"]
    assert a["dimensions"]["overall"] == dict(equalSixSceneMeanByArm={"N3-H":3,"Omega":None}, equalSixSceneMean=None, wins=0, losses=0, ties=5, missing=1)
    assert a["byArm"]["Omega"]["planned"] == 6 and a["byArm"]["Omega"]["unknownFees"] == 1
    assert report["models"]["synthetic-b"]["dimensions"]["language"]["ties"] == 6
    assert report["importantUnresolved"] and len(report["models"]) == 2
    locks[0].write_bytes(locks[0].read_bytes() + b" ")
    try:
        r["summary"](out/"custodian-only.json", locks, commitments)
    except ValueError as exc:
        assert "commitments" in str(exc)
    else:
        raise AssertionError("tampered sheet accepted")
print("PASS: synthetic blind separation, 24 rows, 3 seals, paired aggregation, missingness, unresolved facts, changed seal rejected")
