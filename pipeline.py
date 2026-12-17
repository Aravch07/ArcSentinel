"""Prepare CSV recordings, calibrate on complete captures and export RTL vectors."""
import argparse
from collections import deque
import csv
from dataclasses import dataclass
from itertools import product
import math
from pathlib import Path
import random
import re
import statistics

SCALE = 1000
RATE = 250_000
CAPTURE_SIZE = 128
LABELS = ('normal', 'switching', 'arc')
ROOT = Path(__file__).resolve().parent


@dataclass
class Capture:
    name: str
    split: str
    label: str
    onset: int | None
    samples: list[int]


def synthetic_data(folder):
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / 'manifest.csv').open('w', newline='') as handle:
        manifest = csv.writer(handle)
        manifest.writerow(['file', 'split', 'label', 'onset_index'])
        for group, label in product(range(16), LABELS):
            rng = random.Random(20261217 + 10 * group + LABELS.index(label))
            name = f'g{group:02}_{label}.csv'
            onset = 140 + 3 * group
            with (folder / name).open('w', newline='') as output:
                writer = csv.writer(output)
                writer.writerow(['time_s', 'current_a'])
                offset = rng.uniform(-1, 4)
                for index in range(512):
                    elapsed = index - onset
                    value = offset + rng.gauss(0, 0.018) + 0.035 * math.sin(index * 0.32)
                    if label == 'switching' and elapsed >= 0:
                        value += 0.45 + 0.55 * math.exp(-elapsed / 3) * math.cos(elapsed * 2)
                        if group in {6, 13} and elapsed < 22:
                            value += 0.20 * math.sin(elapsed * 2.1)
                    if label == 'arc' and elapsed >= 0:
                        amplitude = 0.065 if group in {5, 14} else rng.uniform(0.14, 0.52)
                        value += amplitude * math.sin(elapsed * 1.20) + rng.gauss(0, amplitude / 2)
                    writer.writerow([f'{index / RATE:.6f}', f'{value:.6f}'])
            manifest.writerow([name, 'calibration' if group < 8 else 'test',
                               label, onset if label == 'arc' else ''])


def import_mendeley(source, folder):
    """Normalize downloaded version 1 recordings using the repository column order."""
    groups = {}
    pattern = re.compile(r'(test_.+?)(?:_trans([A-D]))?_arc([01])\.csv')
    for path in sorted(source.rglob('*.csv')):
        match = pattern.fullmatch(path.name)
        if match:
            label = 'arc' if match[3] == '1' else 'switching' if match[2] else 'normal'
            groups.setdefault(match[1], {}).setdefault(label, path)
    complete = [group for group in groups.values() if len(group) == len(LABELS)]
    random.Random(2026).shuffle(complete)
    if len(complete) < 2:
        raise ValueError('Provide at least two operating points with all three recording types')
    selected = complete[:16]
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / 'manifest.csv').open('w', newline='') as handle:
        manifest = csv.writer(handle)
        manifest.writerow(['file', 'split', 'label', 'onset_index', 'source_file'])
        for group, recordings in enumerate(selected):
            for label, path in sorted(recordings.items()):
                name = f'g{group:02}_{label}.csv'
                with path.open(encoding='utf-8-sig', newline='') as original, \
                     (folder / name).open('w', newline='') as normalized:
                    reader = csv.reader(original)
                    writer = csv.writer(normalized)
                    writer.writerow(['time_s', 'current_a'])
                    for index, row in enumerate(reader):
                        if len(row) != 6:
                            raise ValueError(f'{path.name}, row {index + 1}: expected six columns')
                        try:
                            time, current = float(row[0]), float(row[1])
                        except ValueError:
                            if index == 0:
                                continue
                            raise
                        writer.writerow([time, current])
                manifest.writerow([name, 'calibration' if group < len(selected) // 2 else 'test',
                                   label, '', path.name])


def load_manifest(manifest, rate, scale):
    recordings = []
    seen = set()
    with manifest.open(encoding='utf-8-sig', newline='') as handle:
        for row in csv.DictReader(handle):
            path = (manifest.parent / row['file']).resolve()
            if path in seen or row['split'] not in ('calibration', 'test') or row['label'] not in LABELS:
                raise ValueError(f'Invalid or duplicate manifest row for {path.name}')
            seen.add(path)
            samples = []
            previous_time = None
            with path.open(encoding='utf-8-sig', newline='') as signal:
                for line in csv.DictReader(signal):
                    time, current = float(line['time_s']), float(line['current_a'])
                    if not math.isfinite(time) or not math.isfinite(current):
                        raise ValueError(f'{path.name}: non-finite sample')
                    if previous_time is not None and not math.isclose(time - previous_time, 1 / rate,
                                                                      rel_tol=0.02):
                        raise ValueError(f'{path.name}: unexpected sample interval at index {len(samples)}')
                    value = round(current * scale)
                    if not -32768 <= value <= 32767:
                        raise ValueError(f'{path.name}: sample overflow, lower --scale')
                    samples.append(value)
                    previous_time = time
            onset = int(row['onset_index']) if row['onset_index'] else None
            if len(samples) < 2 or (onset is not None and not 0 <= onset < len(samples)):
                raise ValueError(f'{path.name}: invalid capture length or onset')
            recordings.append(Capture(path.name, row['split'], row['label'], onset, samples))
    for split in ('calibration', 'test'):
        if {r.label == 'arc' for r in recordings if r.split == split} != {False, True}:
            raise ValueError(f'{split} requires both arc and non-arc recordings')
    return recordings


def differences(samples):
    return [0] + [abs(sample - previous) for previous, sample in zip(samples, samples[1:])]


def trace(deltas, threshold, window, required):
    history = deque([False] * window)
    count = 0
    confirmed = False
    for delta in deltas:
        hit = delta >= threshold
        previous_count = count
        count += hit - history.popleft()
        history.append(hit)
        if count >= required:
            state = 3
            confirmed = True
        elif count:
            state = 2
        else:
            state = 1 if previous_count and not confirmed else 0
            confirmed = False
        yield state, int(hit)


def rate(numerator, denominator):
    return numerator / denominator if denominator else 0.0


def metrics(rows):
    tp = sum(actual and predicted for actual, predicted in rows)
    fp = sum(not actual and predicted for actual, predicted in rows)
    fn = sum(actual and not predicted for actual, predicted in rows)
    tn = len(rows) - tp - fp - fn
    return dict(tp=tp, fp=fp, fn=fn, tn=tn, accuracy=rate(tp + tn, len(rows)),
                precision=rate(tp, tp + fp), recall=rate(tp, tp + fn),
                f1=rate(2 * tp, 2 * tp + fp + fn), false_alarm_rate=rate(fp, fp + tn))


def calibrate(calibration, scale):
    signals = [(r.label == 'arc', differences(r.samples)) for r in calibration]
    thresholds = sorted({max(1, round(value * scale / 1000))
                         for value in (50, 80, 120, 160, 200, 250, 320, 400, 500, 640, 800)})
    candidates = []
    for threshold in thresholds:
        for window in (8, 16, 32):
            peaks = []
            for actual, deltas in signals:
                history = deque([False] * window)
                count = peak = 0
                for delta in deltas:
                    hit = delta >= threshold
                    count += hit - history.popleft()
                    history.append(hit)
                    peak = max(count, peak)
                peaks.append((actual, peak))
            for required in (window // 4, window // 2, 3 * window // 4):
                result = metrics([(actual, peak >= required) for actual, peak in peaks])
                candidates.append(((result['f1'], -result['false_alarm_rate'], -window, -required, -threshold),
                                   (threshold, window, required)))
    return max(candidates)[1]


def write_memory(folder, name, signals):
    words = [f'{sample & 0xffff:04x}' for signal in signals for sample in signal]
    (folder / f'{name}.mem').write_text('\n'.join(words) + '\n', encoding='ascii')
    (folder / f'{name}.coe').write_text(
        'memory_initialization_radix=16;\nmemory_initialization_vector=\n' +
        ',\n'.join(words) + ';\n', encoding='ascii')


def write_demo(output, settings):
    threshold, window, required = settings
    level = min(threshold, 32767)
    if threshold > 32767:
        raise ValueError('Choose a scale that keeps the demo threshold within signed range')
    normal = [0] * CAPTURE_SIZE
    switching = [0] * (CAPTURE_SIZE - 1 - window) + [level] * (window + 1)
    suspicious = [0] * (CAPTURE_SIZE - 1) + [level]
    fault = [0] * (CAPTURE_SIZE // 2) + [level, 0] * (CAPTURE_SIZE // 4)
    (output / 'data').mkdir(parents=True, exist_ok=True)
    (output / 'rtl').mkdir(parents=True, exist_ok=True)
    write_memory(output / 'data', 'replay', (normal, switching, suspicious, fault))
    (output / 'rtl/settings.vh').write_text(
        f'`define ARC_THRESHOLD {threshold}\n`define ARC_WINDOW {window}\n'
        f'`define ARC_REQUIRED {required}\n`define ARC_CAPTURE_SIZE {CAPTURE_SIZE}\n', encoding='ascii')


def write_recording_excerpts(recordings, output, settings):
    threshold, _, _ = settings
    signals = []
    with (output / 'data/excerpts.csv').open('w', newline='') as handle:
        writer = csv.writer(handle)
        writer.writerow(['switch_value', 'source_file', 'label', 'first_index', 'samples'])
        for selection, label in enumerate(('normal', 'switching', 'arc', 'arc')):
            choices = [r for r in recordings if r.split == 'test' and r.label == label
                       and len(r.samples) >= CAPTURE_SIZE]
            if not choices:
                # Arbitrary short CSVs can still be evaluated without board excerpts.
                signals.clear()
                break
            recording = choices[(selection == 3) % len(choices)]
            if recording.onset is not None:
                anchor = recording.onset
            elif label != 'normal':
                deltas = differences(recording.samples)
                anchor = next((index for index, delta in enumerate(deltas) if delta >= threshold),
                              len(deltas) // 2)
            else:
                anchor = 0
            start = max(0, min(anchor - CAPTURE_SIZE // 4, len(recording.samples) - CAPTURE_SIZE))
            signals.append(recording.samples[start:start + CAPTURE_SIZE])
            writer.writerow([selection, recording.name, label, start, CAPTURE_SIZE])
    if signals:
        write_memory(output / 'data', 'excerpts', signals)
    else:
        for suffix in ('csv', 'mem', 'coe'):
            (output / f'data/excerpts.{suffix}').unlink(missing_ok=True)


def evaluate(recordings, output, settings, sampling_rate):
    results = output / 'results'
    results.mkdir(parents=True, exist_ok=True)
    predictions = {'Baseline': [], 'Two-stage': []}
    delays = {method: [] for method in predictions}
    with (results / 'test_vectors.txt').open('w', encoding='ascii') as vectors, \
         (results / 'recordings.csv').open('w', newline='') as details:
        report = csv.writer(details)
        report.writerow(['file', 'label', 'onset_index', 'baseline_trigger_index', 'two_stage_trigger_index'])
        sample_count = 0
        for recording in recordings:
            if recording.split != 'test':
                continue
            actual = recording.label == 'arc'
            first = [None, None]
            after_onset = [None, None]
            vectors.write('1 0000 0 0\n')
            for index, (state, baseline) in enumerate(trace(differences(recording.samples), *settings)):
                sample_count += 1
                vectors.write(f'0 {recording.samples[index] & 0xffff:04x} {state} {baseline}\n')
                for detector, active in enumerate((baseline, state == 3)):
                    if active and first[detector] is None:
                        first[detector] = index
                    if (active and recording.onset is not None and index >= recording.onset
                            and after_onset[detector] is None):
                        after_onset[detector] = index
            report.writerow([recording.name, recording.label, recording.onset, *first])
            for detector, method in enumerate(predictions):
                predictions[method].append((actual, first[detector] is not None))
                if actual and after_onset[detector] is not None:
                    delays[method].append((after_onset[detector] - recording.onset) * 1e6 / sampling_rate)
    with (results / 'metrics.csv').open('w', newline='') as output_csv:
        writer = csv.writer(output_csv)
        names = list(metrics(next(iter(predictions.values()))))
        writer.writerow(['method', *names, 'latency_examples', 'median_latency_us'])
        for method, rows in predictions.items():
            writer.writerow([method, *metrics(rows).values(), len(delays[method]),
                             statistics.median(delays[method]) if delays[method] else ''])
    print(f'Threshold, window, required = {settings}. Wrote {sample_count} held-out RTL vectors.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--synthetic', action='store_true')
    action.add_argument('--manifest', type=Path)
    action.add_argument('--mendeley', type=Path, metavar='EXTRACTED_DIRECTORY')
    parser.add_argument('--output', type=Path, default=ROOT)
    parser.add_argument('--scale', type=float, default=SCALE)
    parser.add_argument('--sample-rate', type=float, default=RATE)
    args = parser.parse_args()
    if not all(math.isfinite(value) and value > 0 for value in (args.scale, args.sample_rate)):
        parser.error('scale and sample rate must be positive and finite')
    manifest = args.manifest
    if args.synthetic:
        if args.sample_rate != RATE:
            parser.error(f'synthetic recordings are generated at {RATE} samples/s')
        folder = args.output / 'data/synthetic'
        synthetic_data(folder)
        manifest = folder / 'manifest.csv'
    elif args.mendeley:
        folder = args.output / 'data/mendeley'
        import_mendeley(args.mendeley, folder)
        manifest = folder / 'manifest.csv'
    recordings = load_manifest(manifest, args.sample_rate, args.scale)
    settings = calibrate([r for r in recordings if r.split == 'calibration'], args.scale)
    write_demo(args.output, settings)
    write_recording_excerpts(recordings, args.output, settings)
    evaluate(recordings, args.output, settings, args.sample_rate)


if __name__ == '__main__':
    main()
