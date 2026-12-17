"use strict";
class ArcDetector {
  constructor({ threshold, window, required }) {
    this.threshold = threshold;
    this.history = Array(window).fill(false);
    this.required = required;
    this.reset();
  }
  reset() {
    this.history.fill(false);
    this.cursor = 0;
    this.previous = null;
    this.count = 0;
    this.confirmed = false;
    this.state = 0;
    this.baselineSeen = false;
    this.tripSeen = false;
  }
  consume(sample) {
    const hit = this.previous !== null && Math.abs(sample - this.previous) >= this.threshold;
    const previousCount = this.count;
    this.count += Number(hit) - Number(this.history[this.cursor]);
    this.history[this.cursor] = hit;
    this.cursor = (this.cursor + 1) % this.history.length;
    this.previous = sample;

    if (this.count >= this.required) {
      this.state = 3;
      this.confirmed = true;
    } else if (this.count > 0) {
      this.state = 2;
    } else {
      this.state = previousCount > 0 && !this.confirmed ? 1 : 0;
      this.confirmed = false;
    }

    this.baselineSeen ||= hit;
    this.tripSeen ||= this.state === 3;
    return { sample, hit, state: this.state };
  }
}
if (typeof module !== "undefined") module.exports = ArcDetector;
