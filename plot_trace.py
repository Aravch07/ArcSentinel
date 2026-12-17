"""Render the four simulation traces captured by the board testbench."""
import csv
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

results = Path(__file__).resolve().parent / 'results'
with (results / 'board_trace.csv').open(newline='') as handle:
    rows = list(csv.DictReader(handle))

figure, axes = plt.subplots(4, 2, figsize=(10, 8), constrained_layout=True, sharex=True)
for selection, name in enumerate(('Normal', 'Switching', 'Suspicious', 'Arc-like')):
    frame = [row for row in rows if int(row['capture']) == selection]
    index = [int(row['index']) for row in frame]
    sample = [int(row['sample']) for row in frame]
    state = [int(row['state']) for row in frame]
    signal, classification = axes[selection]
    signal.step(index, sample, where='post', color='#155e75', linewidth=1.3)
    signal.set_title(f'SW {selection:02b}  ·  {name}', loc='left', fontsize=10)
    signal.set_ylabel('Counts')
    signal.set_ylim(-10, max(100, max(sample) * 1.1))
    classification.step(index, state, where='post', color='#9a3412', linewidth=1.3)
    classification.set_yticks([0, 1, 2, 3], ['Normal', 'Switching', 'Suspicious', 'Arc-like'])
    classification.set_ylim(-0.35, 3.35)
    for axis in (signal, classification):
        axis.grid(alpha=0.24)
        axis.set_xlim(0, 127)
axes[-1, 0].set_xlabel('Consumed sample index')
axes[-1, 1].set_xlabel('Consumed sample index')
figure.suptitle('ArcSentinel board simulation', fontsize=16)
figure.savefig(results / 'board_waveforms.png', dpi=170)
