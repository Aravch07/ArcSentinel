"""Run the board and dataset simulations with Icarus Verilog."""
import argparse
from pathlib import Path
import shutil
import subprocess

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--iverilog', default='iverilog')
parser.add_argument('--vvp', default='vvp')
parser.add_argument('--iverilog-base', type=Path)
args = parser.parse_args()
options = ['-B', str(args.iverilog_base)] if args.iverilog_base else []
results = root / 'results'
shutil.copyfile(root / 'data/replay.mem', results / 'replay.mem')
build = root / 'build'
build.mkdir(exist_ok=True)
try:
    for name, simulation_dir in [('top_tb', results), ('dataset_tb', root)]:
        executable = build / (name + '.vvp')
        subprocess.run([args.iverilog, *options, '-g2012', '-Wall', '-Wno-timescale',
                        '-I', str(root / 'rtl'), '-s', name,
                        '-o', str(executable), *sorted((root / 'rtl').glob('*.v')),
                        root / 'sim' / (name + '.v')], check=True)
        subprocess.run([args.vvp, str(executable)], cwd=simulation_dir, check=True)
finally:
    (results / 'replay.mem').unlink()
