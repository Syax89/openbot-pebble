/*
 * Runs before everything else in the bundle (build.sh puts it at the top).
 * The Pebble SDK cannot read "a ** b", so esbuild writes Math.pow(a, b), which refuses the big
 * integers that the cryptography needs. This makes it accept them; ordinary numbers are untouched.
 */
Math.pow = (function (pow) {
  return function (a, b) {
    if (typeof a !== "bigint") return pow(a, b);
    for (var r = BigInt(1); b > 0; b--) r *= a;
    return r;
  };
})(Math.pow);
