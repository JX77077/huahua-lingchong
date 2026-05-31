#!/usr/bin/env python3
"""
M2 甄别引擎评测 harness (harness.md)。
跑 10 条测试集，输出三条红线：误伤率<10% / 准确率≥80% / 平均延迟。

用法：
  1. 另开终端启动 dev： npm run dev   (默认 http://localhost:3000)
  2. python3 harness/run.py            或   npm run harness
  环境变量 BASE_URL 可改地址。

只用标准库，无需 pip install。
"""
import json
import os
import time
import urllib.request
import urllib.error
from pathlib import Path

BASE_URL = os.environ.get("BASE_URL", "http://localhost:3000")
HERE = Path(__file__).parent
RESULTS_DIR = HERE / "results"

# 绕过系统代理（ShadowsocksX-NG/clash 等会让 localhost 走代理返回 502）。
_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def post(path, payload):
    data = json.dumps(payload).encode()
    req = urllib.request.Request(
        BASE_URL + path, data=data, headers={"Content-Type": "application/json"}
    )
    with _opener.open(req, timeout=30) as r:
        return json.loads(r.read())


def get(path):
    with _opener.open(BASE_URL + path, timeout=30) as r:
        return json.loads(r.read())


def run_case(video_url, user_id="harness_user"):
    """提交并轮询直到完成，返回 (result_dict, latency_sec)。"""
    t0 = time.time()
    started = post("/api/analyze", {"video_url": video_url, "user_id": user_id})
    task_id = started["task_id"]
    for _ in range(80):
        time.sleep(0.5)
        res = get(f"/api/result/{task_id}")
        if res.get("status") == "done":
            return res, time.time() - t0
        if res.get("status") == "error":
            raise RuntimeError(res.get("message"))
    raise TimeoutError("polling timed out")


def representative_verdict(verification):
    """一个 case 多条 claim → 代表性 verdict：wrong > correct > uncertain。"""
    verdicts = [v["verdict"] for v in verification]
    if "wrong" in verdicts:
        return "wrong"
    if "correct" in verdicts:
        return "correct"
    return "uncertain"


def main():
    cases = json.loads((HERE / "test_cases.json").read_text(encoding="utf-8"))
    rows = []
    print(f"\n  M2 甄别 harness — {len(cases)} 条 · {BASE_URL}")
    print("  provider:", "real(LLM_API_KEY 已设)" if os.environ.get("LLM_API_KEY") else "mock")
    print("=" * 72)

    for c in cases:
        try:
            res, latency = run_case(c["id"])
        except Exception as e:  # noqa
            print(f"  ✗ {c['id']:28s} ERROR: {e}")
            rows.append({**c, "actual": "ERROR", "correct": False,
                         "false_alarm": False, "latency": 0, "visual_hit": False})
            continue

        actual = representative_verdict(res["verification"])
        ok = actual == c["expected"]
        false_alarm = c["expected"] == "correct" and actual == "wrong"
        visual_hit = c["has_visual"] and len(res.get("visual_findings", [])) > 0

        mark = "✓" if ok else "✗"
        vis = " 📷" if visual_hit else ("  " if not c["has_visual"] else " ✗no-visual")
        print(f"  {mark} {c['topic']:18s} 期望 {c['expected']:9s} 实际 {actual:9s}"
              f" {latency:4.1f}s{vis}")

        rows.append({**c, "actual": actual, "correct": ok,
                     "false_alarm": false_alarm, "latency": round(latency, 2),
                     "visual_hit": visual_hit})

    n = len(rows)
    accuracy = sum(r["correct"] for r in rows) / n
    false_alarm_rate = sum(r["false_alarm"] for r in rows) / n
    avg_latency = sum(r["latency"] for r in rows) / n
    visual_cases = [r for r in rows if r["has_visual"]]
    visual_hit_rate = (sum(r["visual_hit"] for r in visual_cases) / len(visual_cases)
                       if visual_cases else 0)

    print("=" * 72)
    print("  三条红线：")
    print(f"    准确率        {accuracy*100:5.1f}%   目标 ≥80%   "
          f"{'✅ PASS' if accuracy >= 0.8 else '❌ FAIL'}")
    print(f"    误伤率        {false_alarm_rate*100:5.1f}%   目标 <10%   "
          f"{'✅ PASS' if false_alarm_rate < 0.1 else '❌ FAIL'}  (第一红线)")
    print(f"    平均延迟      {avg_latency:5.1f}s   {'(>30s 需预缓存)' if avg_latency > 30 else ''}")
    print(f"    画面识别命中  {visual_hit_rate*100:5.1f}%")
    print()

    # 落盘，便于对比 prompt/逻辑改动前后的指标变化
    RESULTS_DIR.mkdir(exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    out = RESULTS_DIR / f"run-{stamp}.json"
    out.write_text(json.dumps({
        "base_url": BASE_URL,
        "provider": "real" if os.environ.get("LLM_API_KEY") else "mock",
        "accuracy": accuracy,
        "false_alarm_rate": false_alarm_rate,
        "avg_latency": avg_latency,
        "visual_hit_rate": visual_hit_rate,
        "rows": rows,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"  结果已存：{out.relative_to(HERE.parent)}\n")

    # 红线不达标 → 非零退出码（CI/脚本可感知）
    if accuracy < 0.8 or false_alarm_rate >= 0.1:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
