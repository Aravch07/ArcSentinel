# ArcSentinel

Two-stage, prerecorded DC series arc-like waveform detection for an Artix-7 FPGA. The reference board is a Digilent Basys 3 with an XC7A35T-1CPG236C and a 100 MHz clock. This educational design drives only display and simulated trip signals.

## Live control room

[Open the simulator](https://arcsentinel-pi.vercel.app). The 3D equipment floor and single-line diagram operate the same live DC circuit. Drag to rotate the view. Connect the resistor bank, adjust voltage or torque, then inject an intermittent contact fault. Acknowledge the alarm, remove the fault, reset the relay and close the breaker. Use Pause and Step for individual detector samples.

The fixed-step browser solver integrates motor current and shaft speed every 4 microseconds and solves the bus voltage from the source resistance and connected loads. Feeder current drives the arc detector. Opening the breaker interrupts the current and the motor coasts. A separate 18 A / 100 ms overload relay exists in the browser model. The disturbance recorder freezes up to 64 samples. Simulation time stops outside the control room. Run `node sim/feeder.test.js` to check the model.

## Replay lab

Open [web/index.html](web/index.html) locally or serve the web directory as a static site. The Replay tab starts with a closed breaker and a running virtual motor. Use Inject arc or Switch load to run the two disturbance demos at half speed. The virtual breaker follows the latched trip, while replay continues independently. Use Reset and Play for the full trace. Select pin groups to inspect mappings, toggle SW0 and SW1, or click the centre button to reset. The timing diagram supports seeking. The Digital logic, State machine and Demo guide tabs explain the ADLD design.

The browser uses a sample-level model and bundled snapshots of four ROM fixtures and four synthetic excerpts. Custom settings affect browser replay. Fixed evaluation results use the original calibration. For custom inputs, import time_s,current_a CSVs sampled at 250 kHz with 2–32768 rows. Export CSV saves the full trace.

## Reproduce the included results

Install Python 3.10+ and Icarus Verilog with `iverilog` and `vvp` on PATH. Run from this directory in PowerShell, Command Prompt or a shell:

```sh
python pipeline.py --synthetic
python run_sim.py
```

The first command generates 48 CSV captures and rebuilds the calibrated RTL settings, memory and evaluation results. The second verifies all four board demo cases and matches the RTL against the Python model on every held-out sample. Open `results/board.vcd` in GTKWave to inspect the sample input, state, baseline, trip and display outputs. `results/board_trace.csv` records the actual RTL outputs per consumed sample. `results/metrics.csv` and `results/recordings.csv` contain the recording-level outcomes. To regenerate the plotted waveform from the trace, install Matplotlib and run `python plot_trace.py`.

## Build and demonstrate on a Basys 3

From a Vivado command prompt, in this directory:

```sh
vivado -mode batch -source vivado/build.tcl
```

This creates `build/vivado/ArcSentinel.xpr`, `build/ArcSentinel.bit`, `build/utilization.txt` and `build/timing.txt` after a successful run. Open Hardware Manager in Vivado, connect via the board's USB programming port, and program the FPGA with the generated bitstream. For another board, update the target part, clock divider and pin constraints before building.

Set SW1:SW0, press and release BTNC, and watch the right-hand digit and LEDs. At 100 MHz the board spaces samples by 0.1 seconds so the state changes are visible. Replay ends after about 12.8 seconds and holds the last state until reset.

| SW1:SW0 | Final state | Right digit | Status LED | Baseline ever fired | Simulated trip ever fired |
|---|---|---|---|---|---|
| 00 | Normal | 0 | LD0 | No | No |
| 01 | Switching | 1 | LD1 | Yes | No |
| 10 | Suspicious | 2 | LD2 | Yes | No |
| 11 | Arc-like | 3 | LD3 | Yes | Yes |

LD4 latches any baseline hit, LD5 latches any simulated trip, and LD6 indicates that the last ROM sample was issued. The detector consumes that sample one clock edge later. Reset clears both latches, restarts ROM addressing and selects the new recording. These four deterministic fixtures illustrate individual states. The grouped evaluation recordings have varying noise, offsets, switching shapes and arc-like activity.

To replay excerpts from the evaluation recordings instead of the four demonstration fixtures, run `vivado -mode batch -source vivado/build.tcl -tclargs excerpts`. `data/excerpts.csv` maps the switch positions to recordings and starting indices. The display then reflects the selected data. Full-length evaluation still runs through the simulation testbench.

## Use other recordings

Create a manifest with `file,split,label,onset_index`. Use paths relative to the manifest, splits `calibration` or `test`, and labels `normal`, `switching` or `arc`. The optional onset index is zero-based. Each capture CSV must have `time_s,current_a` columns. Keep related operating conditions and recordings together in the same split. If the current exceeds the signed 16-bit range after quantization, lower the scale.

```sh
python pipeline.py --manifest path/to/manifest.csv --scale 1000 --sample-rate 250000
python run_sim.py
```

For David Dominguez’s *PV DC Series Arc Simulation Data*, v1, CC BY 4.0, download and extract the dataset, then run:

```sh
python pipeline.py --mendeley path/to/extracted/dataset
python run_sim.py
```

The importer extracts the timestamp and total current from the documented six-column files. It derives labels from filename suffixes, selects up to 16 operating points with normal, switching and arc captures, and keeps captures from each selected operating point in the same split. Original filenames are preserved in the generated manifest. Add verified onset indices manually and rerun with `--manifest` if latency is needed. The repository download returned HTTP 403 in the build environment, so the importer was exercised with a local schema fixture and the included metrics come from generated recordings. [Mendeley Data, DOI 10.17632/pd93m3c4rz.1](https://data.mendeley.com/datasets/pd93m3c4rz/1)

## Implementation and measurement

- `sample_input.v` reads synchronous ROM and emits a one-cycle valid strobe. Four banks contain 128 signed 16-bit words each. The production design uses hex initialization and includes a COE export for a Vivado memory IP alternative.
- `arc_detector.v` implements the feature extraction, baseline, persistence count, switching rejection and state transitions in a single sample-synchronous block. A widened subtractor retains the full difference between two signed 16-bit samples. An increment and an eviction update the count as the window shifts. A short unresolved event emits Switching for one sample as the window empties. A confirmed event clears to Normal after its activity runs out. The first sample after reset establishes the reference.
- `arcsentinel_top.v` synchronizes the board inputs, connects replay to the detector and latches the two alarms separately. `display_controller.v` drives the active-low seven-segment output.
- Python sweeps thresholds and persistence settings on calibration recordings, maximizing F1 and breaking ties by fewer false alarms, then shorter windows and lower required count and threshold. The baseline uses the same calibrated difference threshold so the comparison measures the effect of persistence at that threshold.
- A recording is predicted positive if its detector ever asserts. The false-alarm rate uses only normal and switching captures as its denominator. Latency uses the first assertion at or after a labelled onset, conditional on having such an assertion. Reported time uses the source sample rate. Board replay is intentionally slowed down.
- Vivado implementation and on-board measurements are pending. The utilization report gives LUT, register and block memory totals. The timing summary checks whether the 10 ns period is met. Reporting a verified maximum frequency requires implementation at tighter target periods and checking setup and hold timing.

[Digilent Basys 3 master constraints](https://github.com/Digilent/digilent-xdc/blob/master/Basys-3-Master.xdc)


## CSV lab

Choose one of eight examples or load a batch of time_s,current_a files. The lab computes the full trace immediately at the default settings and shows both the last state and the first trip. Additional columns are ignored. Outputs include a per-sample CSV, signed hex MEM and Vivado COE. Each built-in 128-word example occupies one bank of the four-bank ROM. Run `node sim/csv.test.js` from the repository root to verify all eight outcomes.
