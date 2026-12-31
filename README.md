# EluteWindow

[Open EluteWindow · 在线体验](https://loaff123.github.io/elutewindow/)

At 44% B the example mixture separates. At 52% two peaks can coincide. By 64% they separate again in the opposite order. EluteWindow finds the continuous settings that keep **every pair** above a chosen resolution while meeting a latest-apex time limit.

It models a single, constant solvent blend in reversed-phase liquid chromatography. Blend error affects every compound together. Retention uncertainty can move each compound independently. The editor shows a concrete combination of these errors that attains the lowest resolution at the selected setting.

## Try it

With Node.js 22.18 or later, run `node cli.mjs`. No package installation or network is needed. For the editor run `python3 -m http.server 8000 --bind 127.0.0.1` in the project and open [localhost](http://127.0.0.1:8000/). Use a modern browser with ES modules. Calculations stay in the tab.

1. In **Switching order**, select the second green window, then return to **Go to best**. Switch the trace from **Nominal** to **Worst separation**. The table shows times for that realisation and each peak's full possible time range.
2. Click the graph or use the slider and arrow keys. Increase the blend error. Watch how much room remains in each window. **Narrow passage** has a valid interval from 56.45119 to 56.51703% B. Testing whole percentages misses it.
3. Change the log retention endpoints or open JSON. Save a report before reloading. Import recomputes from the input. The CSV lists window midpoints, worst resolution, latest possible apex and the limiting pair. Displayed values are rounded. Use the saved numbers near a boundary.

For the default five peaks, the model gives 41.04320–47.03882 and 56.88221–69.50000% B. The best setting is about 43.99320%, with worst Rs 3.86501. This is a simulated example, not an instrument result. The time cap covers apexes only.

## Files and commands

```sh
node cli.mjs --example > input.json
node cli.mjs input.json > report.json
node cli.mjs --verify report.json
node cli.mjs --csv input.json > windows.csv
echo '{"input":{"lo":20,"hi":70,"dead":1,"cap":18,"plates":10000,"target":1.5,"drift":0.5,"error":0.01,"peaks":[{"name":"A","a":1,"b":0},{"name":"B","a":2,"b":-1}]},"x":45}' | node cli.mjs --probe
```

The probe gives Rs 0 because both retention lines cross at 45%. Use `node cli.mjs -` for a chart on stdin. JSON must be UTF-8, at most 2 MiB with unique keys and finite numbers. Use a plain integer for plates. Invalid input or a replay mismatch exits nonzero. Strict replay compares all parsed fields. Use the same runtime for repeatable floating-point arithmetic. A different math library can shift final digits.

| Field | Meaning and allowed range |
|---|---|
| lo, hi | Calibration endpoints, 0–100% B, at least 1 percentage point apart |
| peaks | 2–32 entries. Distinct names of 1–20 ASCII characters, start with a letter or digit, then letters, digits, internal spaces, periods, underscores or hyphens |
| a, b | Each peak's log₁₀ k at lo and hi, −4 ≤ b ≤ a ≤ 4 |
| dead, cap | Shared void time 0.01–100 min and latest allowed apex 0.01–100000 min |
| plates, target | Common plate count 100–200000 and minimum Rs 0.01–20 |
| drift, error | Absolute blend error in percentage points up to half the span, and per-peak log₁₀ k error 0–0.5. Both bounds are symmetric |

Output status `ok` includes all feasible windows. With `target`, the best attainable point still misses the resolution requirement. With `time`, even the fastest setting fails the time test. Two calibration points cannot establish linearity. Curvature, tailing, variable efficiency and mixtures with additional peaks can change the answer. See the [technical report](REPORT.md) for a real-data counterexample.

## Reproduce the evidence

```sh
node tests/holdout.mjs
sh tests/run.sh
npm ci --ignore-scripts --no-audit --no-fund
CHROMIUM=/usr/bin/chromium BENCH=1 BROWSER=1 sh tests/run.sh
```

The first command runs a published-data example offline. It also writes four inputs under dist/ for the editor. The second needs only Node and Python 3.10+. The final two add the [benchmark and browser tests](evidence/) using a local Chromium. [MIT](LICENSE) covers code and fictional scenarios. The [retention extract](data/retention.json) and [derived holdout record](evidence/holdout.json) are separately licensed under [CC BY-NC-SA 3.0 US](https://creativecommons.org/licenses/by-nc-sa/3.0/us/), from the [Isocratic Retention Database](https://www.retentionprediction.org/hplc/database/) by RetentionPrediction.org, Paul Boswell and colleagues. Neither is bundled with the editor.

## 简体中文

示例混合物在 44% B 时能够分离，在 52% 附近两个峰可能重合，到 64% 时又能分离，出峰顺序也会改变。EluteWindow 用于反相液相色谱等度洗脱教学，计算在配比和保留误差下仍满足所有峰对分离度与最晚峰顶时限的连续区间。

用 Node.js 22.18 或以上版本执行 `node cli.mjs` 即可离线计算。用上面的 Python 静态服务命令启动界面，打开网页后切换至简体中文。点选绿色窗口、拖动滑块或用方向键移动，再对照标称状态和最差分离状态。可以修改峰参数、打开 JSON、保存报告和导出 CSV。重新导入时会根据输入重新计算。

输入 lo、hi 是以百分数表示的两端配比，至少相差 1 个百分点。每个峰的 a、b 为两端的 log₁₀ k，只允许不变或递减。dead 和 cap 分别是死时间和峰顶时限，单位为分钟。plates 是共同塔板数，target 是最低分离度。drift 是各峰共用的配比偏差上限，单位为百分点。error 是各峰可独立变化的 log₁₀ k 偏差上限。其余范围见上表。

默认五峰模型得到两个窗口，约为 41.04320–47.03882% 和 56.88221–69.50000%。最优设定约为 43.99320%，最差分离度约为 3.86501。ok 表示有可行窗口，target 表示时限内无法达到分离目标，time 表示所有设定均超时。示例为模拟结果，时限只计到峰顶。真实曲率、拖尾和柱效变化可能改变结论。

运行 `node tests/holdout.mjs` 复现公开保留数据的留出检验，运行 `sh tests/run.sh` 复现核心测试。详见[技术报告](REPORT.md)。代码和虚构示例采用 MIT 许可，公开数据节选及其留出记录单独适用 CC BY-NC-SA 3.0 美国版许可，来源及链接见上文。
