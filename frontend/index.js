// node_modules/animejs/dist/modules/core/consts.js
var isBrowser = typeof window !== "undefined";
var win = isBrowser ? (
  /** @type {AnimeJSWindow} */
  /** @type {unknown} */
  window
) : null;
var doc = isBrowser ? document : null;
var tweenTypes = {
  OBJECT: 0,
  ATTRIBUTE: 1,
  CSS: 2,
  TRANSFORM: 3,
  CSS_VAR: 4
};
var valueTypes = {
  NUMBER: 0,
  UNIT: 1,
  COLOR: 2,
  COMPLEX: 3
};
var tickModes = {
  NONE: 0,
  AUTO: 1,
  FORCE: 2
};
var compositionTypes = {
  replace: 0,
  none: 1,
  blend: 2
};
var isRegisteredTargetSymbol = /* @__PURE__ */ Symbol();
var isDomSymbol = /* @__PURE__ */ Symbol();
var isSvgSymbol = /* @__PURE__ */ Symbol();
var transformsSymbol = /* @__PURE__ */ Symbol();
var proxyTargetSymbol = /* @__PURE__ */ Symbol();
var minValue = 1e-11;
var maxValue = 1e12;
var K = 1e3;
var maxFps = 240;
var emptyString = "";
var cssVarPrefix = "var(";
var emptyArray = [];
var shortTransforms = /* @__PURE__ */ (() => {
  const map = /* @__PURE__ */ new Map();
  map.set("x", "translateX");
  map.set("y", "translateY");
  map.set("z", "translateZ");
  return map;
})();
var validTransforms = [
  "perspective",
  "translateX",
  "translateY",
  "translateZ",
  "rotate",
  "rotateX",
  "rotateY",
  "rotateZ",
  "scale",
  "scaleX",
  "scaleY",
  "scaleZ",
  "skew",
  "skewX",
  "skewY"
];
var transformsFragmentStrings = /* @__PURE__ */ validTransforms.reduce((a, v) => ({ ...a, [v]: v + "(" }), {});
var noop = () => {
};
var noopModifier = (v) => v;
var validRgbHslRgx = /\)\s*[-.\d]/;
var hexTestRgx = /(^#([\da-f]{3}){1,2}$)|(^#([\da-f]{4}){1,2}$)/i;
var rgbExecRgx = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i;
var rgbaExecRgx = /rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(-?\d+|-?\d*.\d+)\s*\)/i;
var hslExecRgx = /hsl\(\s*(-?\d+|-?\d*.\d+)\s*,\s*(-?\d+|-?\d*.\d+)%\s*,\s*(-?\d+|-?\d*.\d+)%\s*\)/i;
var hslaExecRgx = /hsla\(\s*(-?\d+|-?\d*.\d+)\s*,\s*(-?\d+|-?\d*.\d+)%\s*,\s*(-?\d+|-?\d*.\d+)%\s*,\s*(-?\d+|-?\d*.\d+)\s*\)/i;
var digitWithExponentRgx = /[-+]?\d*\.?\d+(?:e[-+]?\d)?/gi;
var unitsExecRgx = /^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)([a-z]+|%)$/i;
var lowerCaseRgx = /([a-z])([A-Z])/g;
var cssVariableMatchRgx = /var\(\s*(--[\w-]+)(?:\s*,\s*([^)]+))?\s*\)/;

// node_modules/animejs/dist/modules/core/globals.js
var defaults = {
  id: null,
  keyframes: null,
  playbackEase: null,
  playbackRate: 1,
  frameRate: maxFps,
  loop: 0,
  reversed: false,
  alternate: false,
  autoplay: true,
  persist: false,
  duration: K,
  delay: 0,
  loopDelay: 0,
  ease: "out(2)",
  composition: compositionTypes.replace,
  modifier: noopModifier,
  onBegin: noop,
  onBeforeUpdate: noop,
  onUpdate: noop,
  onLoop: noop,
  onPause: noop,
  onComplete: noop,
  onRender: noop
};
var scope = {
  /** @type {Scope} */
  current: null,
  /** @type {Document|DOMTarget} */
  root: doc
};
var globals = {
  /** @type {DefaultsParams} */
  defaults,
  /** @type {Number} */
  precision: 4,
  /** @type {Number} equals 1 in ms mode, 0.001 in s mode */
  timeScale: 1,
  /** @type {Number} */
  tickThreshold: 200,
  /** @type {EditorGlobals|null} */
  editor: null
};
var globalVersions = { version: "4.5.0", engine: null };
if (isBrowser) {
  if (!win.AnimeJS) win.AnimeJS = [];
  win.AnimeJS.push(globalVersions);
}

// node_modules/animejs/dist/modules/core/helpers.js
var toLowerCase = (str) => str.replace(lowerCaseRgx, "$1-$2").toLowerCase();
var stringStartsWith = (str, sub) => str.indexOf(sub) === 0;
var now = Date.now;
var isArr = Array.isArray;
var isObj = (a) => a && a.constructor === Object;
var isNum = (a) => typeof a === "number" && !isNaN(a);
var isStr = (a) => typeof a === "string";
var isFnc = (a) => typeof a === "function";
var isUnd = (a) => typeof a === "undefined";
var isNil = (a) => isUnd(a) || a === null;
var isSvg = (a) => isBrowser && a instanceof SVGElement;
var isHex = (a) => hexTestRgx.test(a);
var isRgb = (a) => stringStartsWith(a, "rgb");
var isHsl = (a) => stringStartsWith(a, "hsl");
var isCol = (a) => isHex(a) || (isRgb(a) || isHsl(a)) && (a[a.length - 1] === ")" || !validRgbHslRgx.test(a));
var isKey = (a) => !globals.defaults.hasOwnProperty(a);
var svgCssReservedProperties = ["opacity", "rotate", "overflow", "color"];
var isValidSVGAttribute = (el, propertyName) => {
  if (svgCssReservedProperties.includes(propertyName)) return false;
  if (el.getAttribute(propertyName) || propertyName in el) {
    if (propertyName === "scale") {
      const elParentNode = (
        /** @type {SVGGeometryElement} */
        /** @type {DOMTarget} */
        el.parentNode
      );
      return elParentNode && elParentNode.tagName === "filter";
    }
    return true;
  }
};
var pow = Math.pow;
var sqrt = Math.sqrt;
var sin = Math.sin;
var cos = Math.cos;
var floor = Math.floor;
var asin = Math.asin;
var PI = Math.PI;
var _round = Math.round;
var clamp = (v, min, max) => v < min ? min : v > max ? max : v;
var round = (v, decimalLength) => {
  if (decimalLength < 0) return v;
  if (!decimalLength) return _round(v);
  const p = 10 ** decimalLength;
  return _round(v * p) / p;
};
var lerp = (start, end, factor) => factor === 1 ? end : factor === 0 ? start : start + (end - start) * factor;
var clampInfinity = (v) => v === Infinity ? maxValue : v === -Infinity ? -maxValue : v;
var normalizeTime = (v) => v <= minValue ? minValue : clampInfinity(round(v, 11));
var cloneArray = (a) => isArr(a) ? [...a] : a;
var mergeObjects = (o1, o2) => {
  const merged = (
    /** @type {T & U} */
    { ...o1 }
  );
  for (let p in o2) {
    const o1p = (
      /** @type {T & U} */
      o1[p]
    );
    merged[p] = isUnd(o1p) ? (
      /** @type {T & U} */
      o2[p]
    ) : o1p;
  }
  return merged;
};
var forEachChildren = (parent, callback, reverse, prevProp = "_prev", nextProp = "_next") => {
  let next = parent._head;
  let adjustedNextProp = nextProp;
  if (reverse) {
    next = parent._tail;
    adjustedNextProp = prevProp;
  }
  while (next) {
    const currentNext = next[adjustedNextProp];
    callback(next);
    next = currentNext;
  }
};
var removeChild = (parent, child, prevProp = "_prev", nextProp = "_next") => {
  const prev = child[prevProp];
  const next = child[nextProp];
  prev ? prev[nextProp] = next : parent._head = next;
  next ? next[prevProp] = prev : parent._tail = prev;
  child[prevProp] = null;
  child[nextProp] = null;
};
var addChild = (parent, child, sortMethod, prevProp = "_prev", nextProp = "_next") => {
  let prev = parent._tail;
  while (prev && sortMethod && sortMethod(prev, child)) prev = prev[prevProp];
  const next = prev ? prev[nextProp] : parent._head;
  prev ? prev[nextProp] = child : parent._head = child;
  next ? next[prevProp] = child : parent._tail = child;
  child[prevProp] = prev;
  child[nextProp] = next;
};

// node_modules/animejs/dist/modules/core/transforms.js
var parseInlineTransforms = (target, propName, animationInlineStyles) => {
  const inlineTransforms = target.style.transform;
  if (inlineTransforms) {
    const cachedTransforms = target[transformsSymbol];
    let pos = 0;
    const len = inlineTransforms.length;
    let fullTranslateValue;
    while (pos < len) {
      while (pos < len && inlineTransforms.charCodeAt(pos) === 32) pos++;
      if (pos >= len) break;
      const nameStart = pos;
      while (pos < len && inlineTransforms.charCodeAt(pos) !== 40) pos++;
      if (pos >= len) break;
      const name = inlineTransforms.substring(nameStart, pos);
      let depth = 1;
      const valueStart = pos + 1;
      let c1 = -1, c2 = -1;
      pos++;
      while (pos < len && depth > 0) {
        const c = inlineTransforms.charCodeAt(pos);
        if (c === 40) depth++;
        else if (c === 41) depth--;
        else if (c === 44 && depth === 1) {
          if (c1 === -1) c1 = pos;
          else if (c2 === -1) c2 = pos;
        }
        pos++;
      }
      const valueEnd = pos - 1;
      if (name === "translate" || name === "translate3d") {
        if (c1 === -1) {
          cachedTransforms.translateX = inlineTransforms.substring(valueStart, valueEnd).trim();
        } else {
          cachedTransforms.translateX = inlineTransforms.substring(valueStart, c1).trim();
          if (c2 === -1) {
            cachedTransforms.translateY = inlineTransforms.substring(c1 + 1, valueEnd).trim();
          } else {
            cachedTransforms.translateY = inlineTransforms.substring(c1 + 1, c2).trim();
            cachedTransforms.translateZ = inlineTransforms.substring(c2 + 1, valueEnd).trim();
          }
        }
        fullTranslateValue = inlineTransforms.substring(valueStart, valueEnd);
      } else if (name === "scale" || name === "scale3d") {
        if (c1 === -1) {
          cachedTransforms.scale = inlineTransforms.substring(valueStart, valueEnd).trim();
        } else {
          cachedTransforms.scaleX = inlineTransforms.substring(valueStart, c1).trim();
          if (c2 === -1) {
            cachedTransforms.scaleY = inlineTransforms.substring(c1 + 1, valueEnd).trim();
          } else {
            cachedTransforms.scaleY = inlineTransforms.substring(c1 + 1, c2).trim();
            cachedTransforms.scaleZ = inlineTransforms.substring(c2 + 1, valueEnd).trim();
          }
        }
      } else {
        cachedTransforms[name] = inlineTransforms.substring(valueStart, valueEnd);
      }
    }
    if (propName === "translate3d" && fullTranslateValue) {
      if (animationInlineStyles) animationInlineStyles[propName] = fullTranslateValue;
      return fullTranslateValue;
    }
    const cached = cachedTransforms[propName];
    if (!isUnd(cached)) {
      if (animationInlineStyles) animationInlineStyles[propName] = cached;
      return cached;
    }
  }
  return propName === "translate3d" ? "0px, 0px, 0px" : propName === "rotate3d" ? "0, 0, 0, 0deg" : stringStartsWith(propName, "scale") ? "1" : stringStartsWith(propName, "rotate") || stringStartsWith(propName, "skew") ? "0deg" : "0px";
};
var buildTransformString = (props) => {
  let str = emptyString;
  for (let i = 0, l = validTransforms.length; i < l; i++) {
    const key2 = validTransforms[i];
    const val = props[key2];
    if (val !== void 0) {
      if (key2 === "translateX") {
        const next = props.translateY;
        if (next !== void 0) {
          const next2 = props.translateZ;
          if (next2 !== void 0) {
            str += `translate3d(${val},${next},${next2}) `;
            i += 2;
          } else {
            str += `translate(${val},${next}) `;
            i += 1;
          }
          continue;
        }
      }
      if (key2 === "scaleX" && props.scale === void 0) {
        const next = props.scaleY;
        if (next !== void 0) {
          const next2 = props.scaleZ;
          if (next2 !== void 0) {
            str += `scale3d(${val},${next},${next2}) `;
            i += 2;
          } else {
            str += `scale(${val},${next}) `;
            i += 1;
          }
          continue;
        }
      }
      str += `${transformsFragmentStrings[key2]}${val}) `;
    }
    if (key2 === "rotateZ") {
      if (props.rotate3d !== void 0) str += `rotate3d(${props.rotate3d}) `;
    }
  }
  if (props.matrix !== void 0) str += `matrix(${props.matrix}) `;
  if (props.matrix3d !== void 0) str += `matrix3d(${props.matrix3d}) `;
  return str;
};

// node_modules/animejs/dist/modules/adapters/registry.js
var adapters = (
  /** @type {Adapter[]} */
  []
);
function resolveAdapterEntry(target, name) {
  if (!target) return null;
  const al = adapters.length;
  outer: for (let i = 0; i < al; i++) {
    const a = adapters[i];
    if (a.detect && !a.detect(target)) continue;
    const tas = a.targetAdapters;
    for (let j = 0, m = tas.length; j < m; j++) {
      const ta = tas[j];
      if (ta.detect(target)) {
        const entry = ta.props[name];
        if (entry && (!entry.gate || entry.gate(target))) return entry;
        break outer;
      }
    }
  }
  for (let i = 0; i < al; i++) {
    const a = adapters[i];
    if (a.detect && !a.detect(target)) continue;
    const rs = a.propertyResolvers;
    for (let j = 0, m = rs.length; j < m; j++) {
      const entry = rs[j](target, name);
      if (entry) return entry;
    }
  }
  return null;
}

// node_modules/animejs/dist/modules/core/colors.js
var rgbToRgba = (rgbValue) => {
  const rgba = rgbExecRgx.exec(rgbValue) || rgbaExecRgx.exec(rgbValue);
  const a = !isUnd(rgba[4]) ? +rgba[4] : 1;
  return [
    +rgba[1],
    +rgba[2],
    +rgba[3],
    a
  ];
};
var hexToRgba = (hexValue) => {
  const hexLength = hexValue.length;
  const isShort = hexLength === 4 || hexLength === 5;
  return [
    +("0x" + hexValue[1] + hexValue[isShort ? 1 : 2]),
    +("0x" + hexValue[isShort ? 2 : 3] + hexValue[isShort ? 2 : 4]),
    +("0x" + hexValue[isShort ? 3 : 5] + hexValue[isShort ? 3 : 6]),
    hexLength === 5 || hexLength === 9 ? +(+("0x" + hexValue[isShort ? 4 : 7] + hexValue[isShort ? 4 : 8]) / 255).toFixed(3) : 1
  ];
};
var hue2rgb = (p, q, t) => {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
};
var hslToRgba = (hslValue) => {
  const hsla = hslExecRgx.exec(hslValue) || hslaExecRgx.exec(hslValue);
  const h = +hsla[1] / 360;
  const s = +hsla[2] / 100;
  const l = +hsla[3] / 100;
  const a = !isUnd(hsla[4]) ? +hsla[4] : 1;
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = round(hue2rgb(p, q, h + 1 / 3) * 255, 0);
    g = round(hue2rgb(p, q, h) * 255, 0);
    b = round(hue2rgb(p, q, h - 1 / 3) * 255, 0);
  }
  return [r, g, b, a];
};
var convertColorStringValuesToRgbaArray = (colorString) => {
  return isRgb(colorString) ? rgbToRgba(colorString) : isHex(colorString) ? hexToRgba(colorString) : isHsl(colorString) ? hslToRgba(colorString) : [0, 0, 0, 1];
};

// node_modules/animejs/dist/modules/core/values.js
var setValue = (targetValue, defaultValue) => {
  return isUnd(targetValue) ? defaultValue : targetValue;
};
var resolveCssVar = (value, target) => {
  const match = value.match(cssVariableMatchRgx);
  const el = target[isDomSymbol] ? target : document.documentElement;
  let computed = getComputedStyle(
    /** @type {HTMLElement} */
    el
  )?.getPropertyValue(match[1]);
  if ((!computed || computed.trim() === emptyString) && match[2]) computed = match[2].trim();
  return computed || 0;
};
var getFunctionValue = (value, target, index, targets, store, prevTween) => {
  if (isFnc(value)) {
    if (!store) {
      const computed = (
        /** @type {Function} */
        value(target, index, targets, prevTween)
      );
      return !isNaN(+computed) ? +computed : computed || 0;
    }
    const func = () => {
      const computed = (
        /** @type {Function} */
        value(target, index, targets, prevTween)
      );
      return !isNaN(+computed) ? +computed : computed || 0;
    };
    store.func = func;
    return func();
  }
  if (isStr(value) && stringStartsWith(value, cssVarPrefix)) {
    if (!store) return resolveCssVar(
      /** @type {String} */
      value,
      target
    );
    const func = () => resolveCssVar(
      /** @type {String} */
      value,
      target
    );
    store.func = func;
    return func();
  }
  return value;
};
var getTweenType = (target, prop) => {
  return !target[isDomSymbol] ? tweenTypes.OBJECT : (
    // Handle SVG attributes
    target[isSvgSymbol] && isValidSVGAttribute(target, prop) ? tweenTypes.ATTRIBUTE : (
      // Handle CSS Transform properties differently than CSS to allow individual animations
      validTransforms.includes(prop) || shortTransforms.get(prop) ? tweenTypes.TRANSFORM : (
        // CSS variables
        stringStartsWith(prop, "--") ? tweenTypes.CSS_VAR : (
          // All other CSS properties
          prop in /** @type {DOMTarget} */
          target.style ? tweenTypes.CSS : (
            // Handle other DOM Attributes
            prop in target ? tweenTypes.OBJECT : tweenTypes.ATTRIBUTE
          )
        )
      )
    )
  );
};
var getCSSValue = (target, propName, animationInlineStyles) => {
  const inlineStyles = target.style[propName];
  if (inlineStyles && animationInlineStyles) {
    animationInlineStyles[propName] = inlineStyles;
  }
  const value = inlineStyles || getComputedStyle(target[proxyTargetSymbol] || target).getPropertyValue(propName);
  return value === "auto" ? "0" : value;
};
var getOriginalAnimatableValue = (target, propName, tweenType, animationInlineStyles) => {
  const type = !isUnd(tweenType) ? tweenType : getTweenType(target, propName);
  const adapterProp = resolveAdapterEntry(target, propName);
  if (adapterProp) {
    const value = adapterProp.get(target);
    if (value && animationInlineStyles) animationInlineStyles[propName] = value;
    return value == null ? 0 : value;
  }
  if (type === tweenTypes.OBJECT) {
    const value = target[propName];
    if (value && animationInlineStyles) animationInlineStyles[propName] = value;
    return value || 0;
  }
  if (type === tweenTypes.ATTRIBUTE) {
    const value = (
      /** @type {DOMTarget} */
      target.getAttribute(propName)
    );
    if (value && animationInlineStyles) animationInlineStyles[propName] = value;
    return value;
  }
  return type === tweenTypes.TRANSFORM ? parseInlineTransforms(
    /** @type {DOMTarget} */
    target,
    propName,
    animationInlineStyles
  ) : type === tweenTypes.CSS_VAR ? getCSSValue(
    /** @type {DOMTarget} */
    target,
    propName,
    animationInlineStyles
  ).trimStart() : getCSSValue(
    /** @type {DOMTarget} */
    target,
    propName,
    animationInlineStyles
  );
};
var getRelativeValue = (x, y, operator) => {
  return operator === "-" ? x - y : operator === "+" ? x + y : x * y;
};
var createDecomposedValueTargetObject = () => {
  return {
    /** @type {valueTypes} */
    t: valueTypes.NUMBER,
    n: 0,
    u: null,
    o: null,
    d: null,
    s: null
  };
};
var decomposeRawValue = (rawValue, targetObject) => {
  targetObject.t = valueTypes.NUMBER;
  targetObject.n = 0;
  targetObject.u = null;
  targetObject.o = null;
  targetObject.d = null;
  targetObject.s = null;
  if (!rawValue) return targetObject;
  const num = +rawValue;
  if (!isNaN(num)) {
    targetObject.n = num;
    return targetObject;
  }
  let str = (
    /** @type {String} */
    rawValue
  );
  if (str[1] === "=") {
    targetObject.o = str[0];
    str = str.slice(2);
  }
  const unitMatch = str.includes(" ") ? false : unitsExecRgx.exec(str);
  if (unitMatch) {
    targetObject.t = valueTypes.UNIT;
    targetObject.n = +unitMatch[1];
    targetObject.u = unitMatch[2];
    return targetObject;
  } else if (targetObject.o) {
    targetObject.n = +str;
    return targetObject;
  } else if (isCol(str)) {
    targetObject.t = valueTypes.COLOR;
    targetObject.d = convertColorStringValuesToRgbaArray(str);
    return targetObject;
  } else {
    const matchedNumbers = str.match(digitWithExponentRgx);
    targetObject.t = valueTypes.COMPLEX;
    targetObject.d = matchedNumbers ? matchedNumbers.map(Number) : [];
    targetObject.s = str.split(digitWithExponentRgx) || [];
    return targetObject;
  }
};
var decomposeTweenValue = (tween, targetObject) => {
  targetObject.t = tween._valueType;
  targetObject.n = tween._toNumber;
  targetObject.u = tween._unit;
  targetObject.o = null;
  targetObject.d = cloneArray(tween._toNumbers);
  targetObject.s = cloneArray(tween._strings);
  return targetObject;
};
var decomposedOriginalValue = createDecomposedValueTargetObject();
var composeComplexValue = (tween, progress, precision) => {
  const mod = tween._modifier;
  const fn = tween._fromNumbers;
  const tn = tween._toNumbers;
  const ts = tween._strings;
  let v = ts[0];
  for (let j = 0, l = tn.length; j < l; j++) {
    const n = (
      /** @type {Number} */
      mod(round(lerp(fn[j], tn[j], progress), precision))
    );
    const s = ts[j + 1];
    v += `${s ? n + s : n}`;
    tween._numbers[j] = n;
  }
  return v;
};

// node_modules/animejs/dist/modules/core/render.js
var render = (tickable, time, muteCallbacks, internalRender, tickMode) => {
  const parent = tickable.parent;
  const duration = tickable.duration;
  const completed = tickable.completed;
  const iterationDuration = tickable.iterationDuration;
  const iterationCount = tickable.iterationCount;
  const _currentIteration = tickable._currentIteration;
  const _loopDelay = tickable._loopDelay;
  const _reversed = tickable._reversed;
  const _alternate = tickable._alternate;
  const _hasChildren = tickable._hasChildren;
  const tickableDelay = tickable._delay;
  const tickablePrevAbsoluteTime = tickable._currentTime;
  const tickableEndTime = tickableDelay + iterationDuration;
  const tickableAbsoluteTime = time - tickableDelay;
  const tickablePrevTime = clamp(tickablePrevAbsoluteTime, -tickableDelay, duration);
  const tickableCurrentTime = clamp(tickableAbsoluteTime, -tickableDelay, duration);
  const deltaTime = tickableAbsoluteTime - tickablePrevAbsoluteTime;
  const isCurrentTimeAboveZero = tickableCurrentTime > 0;
  const isCurrentTimeEqualOrAboveDuration = tickableCurrentTime >= duration;
  const isSetter = duration <= minValue;
  const forcedTick = tickMode === tickModes.FORCE;
  let isOdd = 0;
  let iterationElapsedTime = tickableAbsoluteTime;
  let hasRendered = 0;
  if (iterationCount > 1) {
    const period = iterationDuration + (isCurrentTimeEqualOrAboveDuration ? 0 : _loopDelay);
    const currentIteration = ~~(tickableCurrentTime / period);
    tickable._currentIteration = clamp(currentIteration, 0, iterationCount);
    if (isCurrentTimeEqualOrAboveDuration) tickable._currentIteration--;
    isOdd = tickable._currentIteration % 2;
    iterationElapsedTime = tickableCurrentTime - currentIteration * period || 0;
  }
  const isReversed = _reversed ^ (_alternate && isOdd);
  const _ease = (
    /** @type {Renderable} */
    tickable._ease
  );
  let iterationTime = isCurrentTimeEqualOrAboveDuration ? isReversed ? 0 : duration : isReversed ? iterationDuration - iterationElapsedTime : iterationElapsedTime;
  if (_ease) iterationTime = iterationDuration * _ease(iterationTime / iterationDuration) || 0;
  const isRunningBackwards = (parent ? parent.backwards : tickableAbsoluteTime < tickablePrevAbsoluteTime) ? !isReversed : !!isReversed;
  tickable._currentTime = tickableAbsoluteTime;
  tickable._iterationTime = iterationTime;
  tickable.backwards = isRunningBackwards;
  if (isCurrentTimeAboveZero && !tickable.began) {
    tickable.began = true;
    if (!muteCallbacks && !(parent && (isRunningBackwards || !parent.began))) {
      tickable.onBegin(
        /** @type {CallbackArgument} */
        tickable
      );
    }
  } else if (tickableAbsoluteTime <= 0) {
    tickable.began = false;
  }
  if (!muteCallbacks && !_hasChildren && isCurrentTimeAboveZero && tickable._currentIteration !== _currentIteration) {
    tickable.onLoop(
      /** @type {CallbackArgument} */
      tickable
    );
  }
  if (forcedTick || tickMode === tickModes.AUTO && // Timeline children render from their offset instead of their delay so the gap left by a truncated sibling is covered on seek.
  (time >= (parent && tickableDelay > 0 ? 0 : tickableDelay) && time <= tickableEndTime || // Normal render
  time <= tickableDelay && tickablePrevTime > tickableDelay || // Playhead is before the animation start time so make sure the animation is at its initial state
  time >= tickableEndTime && tickablePrevTime !== duration) || iterationTime >= tickableEndTime && tickablePrevTime !== duration || // iterationTime is per-iteration, compared to the delay to catch a backward seek into a looped iteration's delay region. Exclude the final settled end, where iterationTime clamps to duration and would falsely match the delay region when the delay exceeds the duration.
  iterationTime <= tickableDelay && tickablePrevTime > 0 && !isCurrentTimeEqualOrAboveDuration || time <= tickablePrevTime && tickablePrevTime === duration && completed || // Force a render if a seek occurs on an completed animation
  isCurrentTimeEqualOrAboveDuration && !completed && isSetter) {
    if (isCurrentTimeAboveZero) {
      tickable.computeDeltaTime(tickablePrevTime);
      if (!muteCallbacks) tickable.onBeforeUpdate(
        /** @type {CallbackArgument} */
        tickable
      );
    }
    if (!_hasChildren) {
      const forcedRender = forcedTick || (isRunningBackwards ? deltaTime * -1 : deltaTime) >= globals.tickThreshold;
      const absoluteTime = round(tickable._offset + (parent ? parent._offset : 0) + tickableDelay + iterationTime, 12);
      let tween = (
        /** @type {Tween} */
        /** @type {JSAnimation} */
        tickable._head
      );
      let tweenTarget;
      let tweenStyle;
      let tweenTargetTransforms;
      let tweenTargetTransformsProperties;
      let tweenTransformsNeedUpdate = 0;
      while (tween) {
        const tweenComposition = tween._composition;
        const tweenCurrentTime = tween._currentTime;
        const tweenChangeDuration = tween._changeDuration;
        const tweenAbsEndTime = tween._absoluteStartTime + tween._changeDuration;
        const tweenNextRep = tween._nextRep;
        const tweenPrevRep = tween._prevRep;
        const tweenHasComposition = tweenComposition !== compositionTypes.none;
        const tweenPrevRepEndTime = tweenPrevRep ? tweenPrevRep._absoluteStartTime + tweenPrevRep._changeDuration : 0;
        const tweenPrevRepIsCrossParent = tweenPrevRep && tweenPrevRep.parent !== tween.parent;
        const tweenNextRepTakeover = !tweenNextRep || tweenNextRep._isOverridden ? tweenAbsEndTime : tweenNextRep.parent === tween.parent ? tweenAbsEndTime + tweenNextRep._delay : tweenNextRep._absoluteStartTime < tweenNextRep._absoluteUpdateStartTime ? tweenNextRep._absoluteStartTime : tweenNextRep._absoluteUpdateStartTime;
        if ((forcedRender || // Tail keyframes always re-evaluate the gate so an earlier keyframe cannot leave the target stale by writing past its own range after a backward seek.
        (tweenCurrentTime !== tweenChangeDuration || absoluteTime <= tweenNextRepTakeover || tweenPrevRep && !tweenPrevRepIsCrossParent && (!tweenNextRep || tweenNextRep.parent !== tween.parent)) && // A cross parent tween re-renders its from value from the previous sibling truncated end so the handoff gap holds.
        // A keyframe re-renders its from revert while the next keyframe time is stale so a backward jump over its range cannot leave the next value in place.
        (tweenCurrentTime !== 0 || absoluteTime >= tween._absoluteStartTime || tweenPrevRepIsCrossParent && !tween._hasFromValue && !tweenPrevRep._isOverridden && absoluteTime >= tweenPrevRepEndTime || tweenNextRep && !tweenNextRep._isOverridden && tweenNextRep.parent === tween.parent && tweenNextRep._currentTime !== 0 && iterationTime < tweenNextRep._startTime)) && // Non-first keyframes wait until the iteration reaches their own start before rendering, so the previous keyframe can handle the from-revert when scrubbed backward past this tween's range.
        (!tweenPrevRep || tweenPrevRepIsCrossParent || iterationTime >= tween._startTime) && (!tweenHasComposition || !tween._isOverridden && (!tween._isOverlapped || absoluteTime <= tweenAbsEndTime) && // The next sibling owns the value past its takeover point, so yielding there keeps writes single owner in both directions.
        (!tweenNextRep || tweenNextRep._isOverridden || absoluteTime <= tweenNextRepTakeover) && // The previous sibling owns the value up to its truncated end.
        // Cross parent tweens take over the hold from that point, explicit from values wait for their own start.
        (!tweenPrevRep || (tweenPrevRep._isOverridden || (!tweenPrevRepIsCrossParent ? absoluteTime >= tweenPrevRepEndTime + tween._delay : absoluteTime >= tween._absoluteStartTime || !tween._hasFromValue && absoluteTime >= tweenPrevRepEndTime))))) {
          const tweenNewTime = tween._currentTime = clamp(iterationTime - tween._startTime, 0, tweenChangeDuration);
          const tweenProgress = tween._ease(tweenNewTime / tween._updateDuration);
          const tweenModifier = tween._modifier;
          const tweenValueType = tween._valueType;
          const tweenType = tween._tweenType;
          const tweenIsObject = tweenType === tweenTypes.OBJECT;
          const tweenIsNumber = tweenValueType === valueTypes.NUMBER;
          const tweenPrecision = tweenIsNumber && tweenIsObject || tweenProgress === 0 || tweenProgress === 1 ? -1 : globals.precision;
          let value;
          let number;
          if (tweenIsNumber) {
            value = number = /** @type {Number} */
            tweenModifier(round(lerp(tween._fromNumber, tween._toNumber, tweenProgress), tweenPrecision));
          } else if (tweenValueType === valueTypes.UNIT) {
            number = /** @type {Number} */
            tweenModifier(round(lerp(tween._fromNumber, tween._toNumber, tweenProgress), tweenPrecision));
            value = `${number}${tween._unit}`;
          } else if (tweenValueType === valueTypes.COLOR) {
            const ns = tween._numbers;
            const fn = tween._fromNumbers;
            const tn = tween._toNumbers;
            const omt = 1 - tweenProgress;
            const fr = fn[0], fg = fn[1], fb = fn[2];
            const tr = tn[0], tg = tn[1], tb = tn[2];
            ns[0] = /** @type {Number} */
            tweenModifier(Math.sqrt(fr * fr * omt + tr * tr * tweenProgress));
            ns[1] = /** @type {Number} */
            tweenModifier(Math.sqrt(fg * fg * omt + tg * tg * tweenProgress));
            ns[2] = /** @type {Number} */
            tweenModifier(Math.sqrt(fb * fb * omt + tb * tb * tweenProgress));
            ns[3] = /** @type {Number} */
            tweenModifier(lerp(fn[3], tn[3], tweenProgress));
            if (!tween._setter || internalRender) {
              value = `rgba(${round(ns[0], 0)},${round(ns[1], 0)},${round(ns[2], 0)},${ns[3]})`;
            }
          } else if (tweenValueType === valueTypes.COMPLEX) {
            value = composeComplexValue(tween, tweenProgress, tweenPrecision);
          }
          if (tweenHasComposition) {
            tween._number = number;
          }
          if (!internalRender && tweenComposition !== compositionTypes.blend) {
            const tweenProperty = tween.property;
            tweenTarget = tween.target;
            if (tween._setter) {
              tween._setter(tweenTarget, number, tween);
            } else if (tweenIsObject) {
              tweenTarget[tweenProperty] = value;
            } else if (tweenType === tweenTypes.ATTRIBUTE) {
              tweenTarget.setAttribute(
                tweenProperty,
                /** @type {String} */
                value
              );
            } else {
              tweenStyle = /** @type {DOMTarget} */
              tweenTarget.style;
              if (tweenType === tweenTypes.TRANSFORM) {
                if (tweenTarget !== tweenTargetTransforms) {
                  tweenTargetTransforms = tweenTarget;
                  tweenTargetTransformsProperties = tweenTarget[transformsSymbol];
                }
                tweenTargetTransformsProperties[tweenProperty] = value;
                tweenTransformsNeedUpdate = 1;
              } else if (tweenType === tweenTypes.CSS) {
                tweenStyle[tweenProperty] = value;
              } else if (tweenType === tweenTypes.CSS_VAR) {
                tweenStyle.setProperty(
                  tweenProperty,
                  /** @type {String} */
                  value
                );
              }
            }
            if (isCurrentTimeAboveZero) hasRendered = 1;
          } else {
            tween._value = value;
          }
        } else if (tweenCurrentTime && tweenPrevRep && !tweenPrevRepIsCrossParent && iterationTime < tween._startTime) {
          tween._currentTime = 0;
        }
        if (tweenTransformsNeedUpdate && tween._renderTransforms) {
          tweenStyle.transform = buildTransformString(tweenTargetTransformsProperties);
          tweenTransformsNeedUpdate = 0;
        }
        tween = tween._next;
      }
      if (!muteCallbacks && hasRendered) {
        tickable.onRender(
          /** @type {JSAnimation} */
          tickable
        );
      }
    }
    if (!muteCallbacks && isCurrentTimeAboveZero) {
      tickable.onUpdate(
        /** @type {CallbackArgument} */
        tickable
      );
    }
  }
  if (parent && isSetter) {
    if (!muteCallbacks && // (tickableAbsoluteTime > 0 instead) of (tickableAbsoluteTime >= duration) to prevent floating point precision issues
    // see: https://github.com/juliangarnier/anime/issues/1088
    (parent.began && !isRunningBackwards && tickableAbsoluteTime > 0 && !completed || isRunningBackwards && tickableAbsoluteTime <= minValue && completed)) {
      tickable.onComplete(
        /** @type {CallbackArgument} */
        tickable
      );
      tickable.completed = !isRunningBackwards;
    }
  } else if (isCurrentTimeAboveZero && isCurrentTimeEqualOrAboveDuration) {
    if (iterationCount === Infinity) {
      tickable._startTime += tickable.duration;
    } else if (tickable._currentIteration >= iterationCount - 1) {
      tickable.paused = true;
      if (!completed && !_hasChildren) {
        tickable.completed = true;
        if (!muteCallbacks && !(parent && (isRunningBackwards || !parent.began))) {
          tickable.onComplete(
            /** @type {CallbackArgument} */
            tickable
          );
          tickable._resolve(
            /** @type {CallbackArgument} */
            tickable
          );
        }
      }
    }
  } else {
    tickable.completed = false;
  }
  return hasRendered;
};
var tick = (tickable, time, muteCallbacks, internalRender, tickMode) => {
  const _currentIteration = tickable._currentIteration;
  render(tickable, time, muteCallbacks, internalRender, tickMode);
  if (tickable._hasChildren) {
    const tl = (
      /** @type {Timeline} */
      tickable
    );
    const tlIsRunningBackwards = tl.backwards;
    const tlChildrenTime = internalRender ? time : tl._iterationTime;
    const tlCildrenTickTime = now();
    let tlChildrenHasRendered = 0;
    let tlChildrenHaveCompleted = true;
    if (!internalRender && tl._currentIteration !== _currentIteration) {
      const tlIterationDuration = tl.iterationDuration;
      forEachChildren(tl, (child) => {
        if (!tlIsRunningBackwards) {
          if (!child.completed && !child.backwards && child._currentTime < child.iterationDuration) {
            render(child, tlIterationDuration, muteCallbacks, 1, tickModes.FORCE);
          }
          child.began = false;
          child.completed = false;
        } else {
          const childDuration = child.duration;
          const childStartTime = child._offset + child._delay;
          const childEndTime = childStartTime + childDuration;
          if (!muteCallbacks && childDuration <= minValue && (!childStartTime || childEndTime === tlIterationDuration)) {
            child.onComplete(child);
          }
        }
      });
      if (!muteCallbacks) tl.onLoop(
        /** @type {CallbackArgument} */
        tl
      );
    }
    forEachChildren(tl, (child) => {
      const childTime = round((tlChildrenTime - child._offset) * child._speed, 12);
      if (tlIsRunningBackwards && childTime > child._delay + child.duration) return;
      const childTickMode = child._fps < tl._fps ? child.requestTick(tlCildrenTickTime) : tickMode;
      tlChildrenHasRendered += render(child, childTime, muteCallbacks, internalRender, childTickMode);
      if (!child.completed && tlChildrenHaveCompleted) tlChildrenHaveCompleted = false;
    }, tlIsRunningBackwards);
    if (!muteCallbacks && tlChildrenHasRendered) tl.onRender(
      /** @type {CallbackArgument} */
      tl
    );
    if ((tlChildrenHaveCompleted || tlIsRunningBackwards) && tl._currentTime >= tl.duration) {
      tl.paused = true;
      if (!tl.completed) {
        tl.completed = true;
        if (!muteCallbacks) {
          tl.onComplete(
            /** @type {CallbackArgument} */
            tl
          );
          tl._resolve(
            /** @type {CallbackArgument} */
            tl
          );
        }
      }
    }
  }
};

// node_modules/animejs/dist/modules/core/styles.js
var propertyNamesCache = {};
var sanitizePropertyName = (propertyName, target, tweenType) => {
  if (tweenType === tweenTypes.TRANSFORM) {
    const t = shortTransforms.get(propertyName);
    return t ? t : propertyName;
  } else if (tweenType === tweenTypes.CSS || // Handle special cases where properties like "strokeDashoffset" needs to be set as "stroke-dashoffset"
  // but properties like "baseFrequency" should stay in lowerCamelCase
  tweenType === tweenTypes.ATTRIBUTE && (isSvg(target) && propertyName in /** @type {DOMTarget} */
  target.style)) {
    const cachedPropertyName = propertyNamesCache[propertyName];
    if (cachedPropertyName) {
      return cachedPropertyName;
    } else {
      const lowerCaseName = propertyName ? toLowerCase(propertyName) : propertyName;
      propertyNamesCache[propertyName] = lowerCaseName;
      return lowerCaseName;
    }
  } else {
    return propertyName;
  }
};
var revertValues = (renderable, inlineStylesOnly = false) => {
  if (renderable._hasChildren) {
    forEachChildren(renderable, (child) => revertValues(child, inlineStylesOnly), true);
  } else {
    const animation = (
      /** @type {JSAnimation} */
      renderable
    );
    animation.pause();
    forEachChildren(animation, (tween) => {
      const tweenProperty = tween.property;
      const tweenTarget = tween.target;
      const tweenType = tween._tweenType;
      const originalInlinedValue = tween._inlineValue;
      const tweenHadNoInlineValue = isNil(originalInlinedValue) || originalInlinedValue === emptyString;
      if (tween._setter) {
        if (!inlineStylesOnly && !tweenHadNoInlineValue) {
          decomposeRawValue(originalInlinedValue, decomposedOriginalValue);
          if (decomposedOriginalValue.d) {
            const src = decomposedOriginalValue.d;
            const dst = tween._numbers;
            for (let i = 0, l = src.length; i < l; i++) dst[i] = src[i];
          } else {
            tween._number = decomposedOriginalValue.n;
          }
          tween._setter(tween.target, tween._number, tween);
        }
      } else if (tweenType === tweenTypes.OBJECT) {
        if (!inlineStylesOnly && !tweenHadNoInlineValue) {
          tweenTarget[tweenProperty] = originalInlinedValue;
        }
      } else if (tweenTarget[isDomSymbol]) {
        if (tweenType === tweenTypes.ATTRIBUTE) {
          if (!inlineStylesOnly) {
            if (tweenHadNoInlineValue) {
              tweenTarget.removeAttribute(tweenProperty);
            } else {
              tweenTarget.setAttribute(
                tweenProperty,
                /** @type {String} */
                originalInlinedValue
              );
            }
          }
        } else {
          const targetStyle = (
            /** @type {DOMTarget} */
            tweenTarget.style
          );
          if (tweenType === tweenTypes.TRANSFORM) {
            const cachedTransforms = tweenTarget[transformsSymbol];
            if (tweenHadNoInlineValue) {
              delete cachedTransforms[tweenProperty];
            } else {
              cachedTransforms[tweenProperty] = originalInlinedValue;
            }
            if (tween._renderTransforms) {
              if (!Object.keys(cachedTransforms).length) {
                targetStyle.removeProperty("transform");
              } else {
                targetStyle.transform = buildTransformString(cachedTransforms);
              }
            }
          } else {
            if (tweenHadNoInlineValue) {
              targetStyle.removeProperty(toLowerCase(tweenProperty));
            } else {
              targetStyle[tweenProperty] = originalInlinedValue;
            }
          }
        }
      }
      if (tweenTarget[isDomSymbol] && animation._tail === tween) {
        animation.targets.forEach((t) => {
          if (t.getAttribute && t.getAttribute("style") === emptyString) {
            t.removeAttribute("style");
          }
        });
      }
    });
  }
  return renderable;
};

// node_modules/animejs/dist/modules/core/clock.js
var Clock = class {
  /** @param {Number} [initTime] */
  constructor(initTime = 0) {
    this.deltaTime = 0;
    this._currentTime = initTime;
    this._lastTickTime = initTime;
    this._startTime = initTime;
    this._lastTime = initTime;
    this._frameDuration = K / maxFps;
    this._fps = maxFps;
    this._speed = 1;
    this._hasChildren = false;
    this._head = null;
    this._tail = null;
  }
  get fps() {
    return this._fps;
  }
  set fps(frameRate) {
    const fr = +frameRate;
    const fps = fr < minValue ? minValue : fr;
    const frameDuration = K / fps;
    if (fps > defaults.frameRate) defaults.frameRate = fps;
    this._fps = fps;
    this._frameDuration = frameDuration;
  }
  get speed() {
    return this._speed;
  }
  set speed(playbackRate) {
    const pbr = +playbackRate;
    this._speed = pbr < minValue ? minValue : pbr;
  }
  /**
   * @param  {Number} time
   * @return {tickModes}
   */
  requestTick(time) {
    const frameDuration = this._frameDuration;
    const elapsed = time - this._lastTickTime;
    const scaled = frameDuration * 0.25;
    const tolerance = scaled < 4 ? scaled : 4;
    if (elapsed + tolerance < frameDuration) return tickModes.NONE;
    this._lastTickTime = elapsed >= frameDuration ? time - elapsed % frameDuration : time;
    return tickModes.AUTO;
  }
  /**
   * @param  {Number} time
   * @return {Number}
   */
  computeDeltaTime(time) {
    const delta = time - this._lastTime;
    this.deltaTime = delta;
    this._lastTime = time;
    return delta;
  }
};

// node_modules/animejs/dist/modules/animation/additive.js
var additive = {
  animation: null,
  update: noop
};
var addAdditiveAnimation = (lookups2) => {
  let animation = additive.animation;
  if (!animation) {
    animation = {
      duration: minValue,
      computeDeltaTime: noop,
      _offset: 0,
      _delay: 0,
      _head: null,
      _tail: null
    };
    additive.animation = animation;
    additive.update = () => {
      lookups2.forEach((propertyAnimation) => {
        for (let propertyName in propertyAnimation) {
          const tweens = propertyAnimation[propertyName];
          const lookupTween = tweens._head;
          if (lookupTween) {
            const valueType = lookupTween._valueType;
            const additiveValues = valueType === valueTypes.COMPLEX || valueType === valueTypes.COLOR ? cloneArray(lookupTween._fromNumbers) : null;
            let additiveValue = lookupTween._fromNumber;
            let tween = tweens._tail;
            while (tween && tween !== lookupTween) {
              if (additiveValues) {
                for (let i = 0, l = tween._numbers.length; i < l; i++) additiveValues[i] += tween._numbers[i];
              } else {
                additiveValue += tween._number;
              }
              tween = tween._prevAdd;
            }
            lookupTween._toNumber = additiveValue;
            lookupTween._toNumbers = additiveValues;
          }
        }
      });
      render(animation, 1, 1, 0, tickModes.FORCE);
    };
  }
  return animation;
};

// node_modules/animejs/dist/modules/engine/engine.js
var engineTickMethod = /* @__PURE__ */ (() => isBrowser ? requestAnimationFrame : setImmediate)();
var engineCancelMethod = /* @__PURE__ */ (() => isBrowser ? cancelAnimationFrame : clearImmediate)();
var Engine = class extends Clock {
  /** @param {Number} [initTime] */
  constructor(initTime) {
    super(initTime);
    this.useDefaultMainLoop = true;
    this.pauseOnDocumentHidden = true;
    this.defaults = defaults;
    this.paused = true;
    this.reqId = 0;
  }
  update() {
    const time = this._currentTime = now();
    if (this.requestTick(time)) {
      this.computeDeltaTime(time);
      const engineSpeed = this._speed;
      const engineFps = this._fps;
      let activeTickable = (
        /** @type {Tickable} */
        this._head
      );
      while (activeTickable) {
        const nextTickable = activeTickable._next;
        if (!activeTickable.paused) {
          tick(
            activeTickable,
            (time - activeTickable._startTime) * activeTickable._speed * engineSpeed,
            0,
            // !muteCallbacks
            0,
            // !internalRender
            activeTickable._fps < engineFps ? activeTickable.requestTick(time) : tickModes.AUTO
          );
        } else {
          removeChild(this, activeTickable);
          this._hasChildren = !!this._tail;
          activeTickable._running = false;
          if (activeTickable.completed && !activeTickable._cancelled) {
            activeTickable.cancel();
          }
        }
        activeTickable = nextTickable;
      }
      additive.update();
    }
  }
  wake() {
    if (this.useDefaultMainLoop && !this.reqId) {
      this.requestTick(now());
      this.reqId = engineTickMethod(tickEngine);
    }
    return this;
  }
  pause() {
    if (!this.reqId) return;
    this.paused = true;
    return killEngine();
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    forEachChildren(this, (child) => child.resetTime());
    return this.wake();
  }
  // Getter and setter for speed
  get speed() {
    return this._speed * (globals.timeScale === 1 ? 1 : K);
  }
  set speed(playbackRate) {
    const speed = playbackRate * globals.timeScale;
    if (this._speed === speed) return;
    this._speed = speed;
    forEachChildren(this, (child) => child.speed = child._speed);
  }
  // Getter and setter for timeUnit
  get timeUnit() {
    return globals.timeScale === 1 ? "ms" : "s";
  }
  set timeUnit(unit) {
    const secondsScale = 1e-3;
    const isSecond = unit === "s";
    const newScale = isSecond ? secondsScale : 1;
    if (globals.timeScale !== newScale) {
      globals.timeScale = newScale;
      globals.tickThreshold = 200 * newScale;
      const scaleFactor = isSecond ? secondsScale : K;
      this.defaults.duration *= scaleFactor;
      this._speed *= scaleFactor;
    }
  }
  // Getter and setter for precision
  get precision() {
    return globals.precision;
  }
  set precision(precision) {
    globals.precision = precision;
  }
};
var engine = /* @__PURE__ */ (() => {
  const engine2 = new Engine(now());
  if (isBrowser) {
    globalVersions.engine = engine2;
    doc.addEventListener("visibilitychange", () => {
      if (!engine2.pauseOnDocumentHidden) return;
      doc.hidden ? engine2.pause() : engine2.resume();
    });
  }
  return engine2;
})();
var tickEngine = () => {
  if (engine._head) {
    engine.reqId = engineTickMethod(tickEngine);
    engine.update();
  } else {
    engine.reqId = 0;
  }
};
var killEngine = () => {
  engineCancelMethod(
    /** @type {NodeJS.Immediate & Number} */
    engine.reqId
  );
  engine.reqId = 0;
  return engine;
};

// node_modules/animejs/dist/modules/animation/composition.js
var lookups = {
  /** @type {TweenReplaceLookups} */
  _rep: /* @__PURE__ */ new WeakMap(),
  /** @type {TweenAdditiveLookups} */
  _add: /* @__PURE__ */ new Map()
};
var getTweenSiblings = (target, property, lookup = "_rep") => {
  const lookupMap = lookups[lookup];
  let targetLookup = lookupMap.get(target);
  if (!targetLookup) {
    targetLookup = {};
    lookupMap.set(target, targetLookup);
  }
  return targetLookup[property] ? targetLookup[property] : targetLookup[property] = {
    _head: null,
    _tail: null
  };
};
var addTweenSortMethod = (p, c) => {
  return p._isOverridden || p._absoluteStartTime > c._absoluteStartTime;
};
var overrideTween = (tween) => {
  tween._isOverlapped = 1;
  tween._isOverridden = 1;
  tween._changeDuration = minValue;
  tween._currentTime = minValue;
};
var composeTween = (tween, siblings) => {
  const tweenCompositionType = tween._composition;
  if (tweenCompositionType === compositionTypes.replace) {
    const tweenAbsStartTime = tween._absoluteStartTime;
    addChild(siblings, tween, addTweenSortMethod, "_prevRep", "_nextRep");
    const prevSibling = tween._prevRep;
    if (prevSibling) {
      const prevParent = prevSibling.parent;
      const prevAbsEndTime = prevSibling._absoluteEndTime;
      if (
        // Check if the previous tween is from a different animation
        tween.parent.id !== prevParent.id && // Check if the animation has loops
        prevParent.iterationCount > 1 && // Check if _absoluteChangeEndTime of last loop overlaps the current tween
        prevAbsEndTime + (prevParent.duration - prevParent.iterationDuration) > tweenAbsStartTime
      ) {
        overrideTween(prevSibling);
        let prevPrevSibling = prevSibling._prevRep;
        while (prevPrevSibling && prevPrevSibling.parent.id === prevParent.id) {
          overrideTween(prevPrevSibling);
          prevPrevSibling = prevPrevSibling._prevRep;
        }
      }
      const absoluteUpdateStartTime = tween._absoluteUpdateStartTime;
      if (prevAbsEndTime > absoluteUpdateStartTime) {
        const prevChangeStartTime = prevSibling._startTime;
        const prevTLOffset = prevAbsEndTime - (prevChangeStartTime + prevSibling._updateDuration);
        const updatedPrevChangeDuration = round(absoluteUpdateStartTime - prevTLOffset - prevChangeStartTime, 12);
        prevSibling._changeDuration = updatedPrevChangeDuration;
        prevSibling._currentTime = updatedPrevChangeDuration;
        prevSibling._isOverlapped = 1;
        if (updatedPrevChangeDuration < minValue) {
          overrideTween(prevSibling);
        }
      }
      const tweenParentTL = tween.parent.parent;
      if (!tweenParentTL || tweenParentTL !== prevParent.parent) {
        let pausePrevParentAnimation = true;
        forEachChildren(prevParent, (t) => {
          if (!t._isOverlapped) pausePrevParentAnimation = false;
        });
        if (pausePrevParentAnimation) {
          const prevParentTL = prevParent.parent;
          if (prevParentTL) {
            let pausePrevParentTL = true;
            forEachChildren(prevParentTL, (a) => {
              if (a !== prevParent) {
                forEachChildren(a, (t) => {
                  if (!t._isOverlapped) pausePrevParentTL = false;
                });
              }
            });
            if (pausePrevParentTL) {
              prevParentTL.cancel();
            }
          } else {
            prevParent.cancel();
          }
        }
      }
    }
  } else if (tweenCompositionType === compositionTypes.blend) {
    const additiveTweenSiblings = getTweenSiblings(tween.target, tween.property, "_add");
    const additiveAnimation = addAdditiveAnimation(lookups._add);
    let lookupTween = additiveTweenSiblings._head;
    if (!lookupTween) {
      lookupTween = { ...tween };
      lookupTween._composition = compositionTypes.replace;
      lookupTween._updateDuration = minValue;
      lookupTween._startTime = 0;
      lookupTween._numbers = cloneArray(tween._fromNumbers);
      lookupTween._number = 0;
      lookupTween._next = null;
      lookupTween._prev = null;
      addChild(additiveTweenSiblings, lookupTween);
      addChild(additiveAnimation, lookupTween);
    }
    const toNumber = tween._toNumber;
    tween._fromNumber = lookupTween._fromNumber - toNumber;
    tween._toNumber = 0;
    tween._numbers = cloneArray(tween._fromNumbers);
    tween._number = 0;
    lookupTween._fromNumber = toNumber;
    if (tween._toNumbers.length) {
      const toNumbers = cloneArray(tween._toNumbers);
      toNumbers.forEach((value, i) => {
        tween._fromNumbers[i] = lookupTween._fromNumbers[i] - value;
        tween._toNumbers[i] = 0;
      });
      lookupTween._fromNumbers = toNumbers;
    }
    addChild(additiveTweenSiblings, tween, null, "_prevAdd", "_nextAdd");
  }
  return tween;
};
var removeTweenSliblings = (tween) => {
  const tweenComposition = tween._composition;
  if (tweenComposition !== compositionTypes.none) {
    const tweenTarget = tween.target;
    const tweenProperty = tween.property;
    const replaceTweensLookup = lookups._rep;
    const replaceTargetProps = replaceTweensLookup.get(tweenTarget);
    const tweenReplaceSiblings = replaceTargetProps[tweenProperty];
    removeChild(tweenReplaceSiblings, tween, "_prevRep", "_nextRep");
    if (tweenComposition === compositionTypes.blend) {
      const addTweensLookup = lookups._add;
      const addTargetProps = addTweensLookup.get(tweenTarget);
      if (!addTargetProps) return;
      const additiveTweenSiblings = addTargetProps[tweenProperty];
      const additiveAnimation = additive.animation;
      removeChild(additiveTweenSiblings, tween, "_prevAdd", "_nextAdd");
      const lookupTween = additiveTweenSiblings._head;
      if (lookupTween && lookupTween === additiveTweenSiblings._tail) {
        removeChild(additiveTweenSiblings, lookupTween, "_prevAdd", "_nextAdd");
        removeChild(additiveAnimation, lookupTween);
        let shouldClean = true;
        for (let prop in addTargetProps) {
          if (addTargetProps[prop]._head) {
            shouldClean = false;
            break;
          }
        }
        if (shouldClean) {
          addTweensLookup.delete(tweenTarget);
        }
      }
    }
  }
  return tween;
};

// node_modules/animejs/dist/modules/timer/timer.js
var resetTimerProperties = (timer) => {
  timer.paused = true;
  timer.began = false;
  timer.completed = false;
  return timer;
};
var reviveTimer = (timer) => {
  if (!timer._cancelled) return timer;
  if (timer._hasChildren) {
    forEachChildren(timer, reviveTimer);
  } else {
    forEachChildren(timer, (tween) => {
      if (tween._composition !== compositionTypes.none) {
        composeTween(tween, getTweenSiblings(tween.target, tween.property));
      }
    });
  }
  timer._cancelled = 0;
  return timer;
};
var timerId = 0;
var sortByPriority = (prev, child) => prev._priority > child._priority;
var Timer = class extends Clock {
  /**
   * @param {TimerParams} [parameters]
   * @param {Timeline} [parent]
   * @param {Number} [parentPosition]
   */
  constructor(parameters = {}, parent = null, parentPosition = 0) {
    super(0);
    ++timerId;
    const {
      id,
      delay,
      duration,
      reversed,
      alternate,
      loop,
      loopDelay,
      autoplay,
      frameRate,
      playbackRate,
      priority,
      onComplete,
      onLoop,
      onPause,
      onBegin,
      onBeforeUpdate,
      onUpdate
    } = parameters;
    if (scope.current) scope.current.register(this);
    const timerInitTime = parent ? 0 : engine._lastTickTime;
    const timerDefaults = parent ? parent.defaults : globals.defaults;
    const timerDelay = (
      /** @type {Number} */
      isFnc(delay) || isUnd(delay) ? timerDefaults.delay : +delay
    );
    const timerDuration = isFnc(duration) || isUnd(duration) ? Infinity : +duration;
    const timerLoop = setValue(loop, timerDefaults.loop);
    const timerLoopDelay = setValue(loopDelay, timerDefaults.loopDelay);
    let timerIterationCount = timerLoop === true || timerLoop === Infinity || /** @type {Number} */
    timerLoop < 0 ? Infinity : (
      /** @type {Number} */
      timerLoop + 1
    );
    let offsetPosition = 0;
    if (parent) {
      offsetPosition = parentPosition;
    } else {
      if (!engine.reqId) engine.requestTick(now());
      offsetPosition = (engine._lastTickTime - engine._startTime) * globals.timeScale;
    }
    this.id = !isUnd(id) ? id : timerId;
    this.parent = parent;
    this.duration = clampInfinity((timerDuration + timerLoopDelay) * timerIterationCount - timerLoopDelay) || minValue;
    this.backwards = false;
    this.paused = true;
    this.began = false;
    this.completed = false;
    this.onBegin = onBegin || timerDefaults.onBegin;
    this.onBeforeUpdate = onBeforeUpdate || timerDefaults.onBeforeUpdate;
    this.onUpdate = onUpdate || timerDefaults.onUpdate;
    this.onLoop = onLoop || timerDefaults.onLoop;
    this.onPause = onPause || timerDefaults.onPause;
    this.onComplete = onComplete || timerDefaults.onComplete;
    this.iterationDuration = timerDuration;
    this.iterationCount = timerIterationCount;
    this._autoplay = parent ? false : setValue(autoplay, timerDefaults.autoplay);
    this._offset = offsetPosition;
    this._delay = timerDelay;
    this._loopDelay = timerLoopDelay;
    this._iterationTime = 0;
    this._currentIteration = 0;
    this._resolve = noop;
    this._running = false;
    this._reversed = +setValue(reversed, timerDefaults.reversed);
    this._reverse = this._reversed;
    this._cancelled = 0;
    this._alternate = setValue(alternate, timerDefaults.alternate);
    this._prev = null;
    this._next = null;
    this._lastTickTime = timerInitTime;
    this._startTime = timerInitTime;
    this._lastTime = timerInitTime;
    this._fps = setValue(frameRate, timerDefaults.frameRate);
    this._speed = setValue(playbackRate, timerDefaults.playbackRate);
    this._priority = +setValue(priority, 1);
  }
  get cancelled() {
    return !!this._cancelled;
  }
  set cancelled(cancelled) {
    cancelled ? this.cancel() : this.reset(true).play();
  }
  get currentTime() {
    return clamp(round(this._currentTime, globals.precision), -this._delay, this.duration);
  }
  set currentTime(time) {
    const paused = this.paused;
    this.pause().seek(+time);
    if (!paused) this.resume();
  }
  get iterationCurrentTime() {
    return clamp(round(this._iterationTime, globals.precision), 0, this.iterationDuration);
  }
  set iterationCurrentTime(time) {
    this.currentTime = this.iterationDuration * this._currentIteration + time;
  }
  get progress() {
    return clamp(round(this._currentTime / this.duration, 10), 0, 1);
  }
  set progress(progress) {
    this.currentTime = this.duration * progress;
  }
  get iterationProgress() {
    return clamp(round(this._iterationTime / this.iterationDuration, 10), 0, 1);
  }
  set iterationProgress(progress) {
    const iterationDuration = this.iterationDuration;
    this.currentTime = iterationDuration * this._currentIteration + iterationDuration * progress;
  }
  get currentIteration() {
    return this._currentIteration;
  }
  set currentIteration(iterationCount) {
    this.currentTime = this.iterationDuration * clamp(+iterationCount, 0, this.iterationCount - 1);
  }
  get reversed() {
    return !!this._reversed;
  }
  set reversed(reverse) {
    reverse ? this.reverse() : this.play();
  }
  get speed() {
    return super.speed;
  }
  set speed(playbackRate) {
    super.speed = playbackRate;
    this.resetTime();
  }
  /**
   * @param  {Boolean} [softReset]
   * @return {this}
   */
  reset(softReset = false) {
    reviveTimer(this);
    if (this._reversed && !this._reverse) this.reversed = false;
    this._iterationTime = this.iterationDuration;
    tick(this, 0, 1, ~~softReset, tickModes.FORCE);
    resetTimerProperties(this);
    if (this._hasChildren) {
      forEachChildren(this, resetTimerProperties);
    }
    return this;
  }
  /**
   * @param  {Boolean} internalRender
   * @return {this}
   */
  init(internalRender = false) {
    this.fps = this._fps;
    this.speed = this._speed;
    if (!internalRender && this._hasChildren) {
      tick(this, this.duration, 1, ~~internalRender, tickModes.FORCE);
    }
    this.reset(internalRender);
    const autoplay = this._autoplay;
    if (autoplay === true) {
      this.resume();
    } else if (autoplay && !isUnd(
      /** @type {ScrollObserver} */
      autoplay.linked
    )) {
      autoplay.link(this);
    }
    return this;
  }
  /** @return {this} */
  resetTime() {
    const timeScale = 1 / (this._speed * engine._speed);
    this._startTime = now() - (this._currentTime + this._delay) * timeScale;
    return this;
  }
  /** @return {this} */
  pause() {
    if (this.paused) return this;
    this.paused = true;
    this.onPause(this);
    return this;
  }
  /** @return {this} */
  resume() {
    if (!this.paused) return this;
    this.paused = false;
    if (this.duration <= minValue && !this._hasChildren) {
      tick(this, minValue, 0, 0, tickModes.FORCE);
    } else {
      if (!this._running) {
        addChild(engine, this, sortByPriority);
        engine._hasChildren = true;
        this._running = true;
      }
      this.resetTime();
      this._startTime -= 12;
      engine.wake();
    }
    return this;
  }
  /** @return {this} */
  restart() {
    return this.reset().resume();
  }
  /**
   * @param  {Number} time
   * @param  {Boolean|Number} [muteCallbacks]
   * @param  {Boolean|Number} [internalRender]
   * @return {this}
   */
  seek(time, muteCallbacks = 0, internalRender = 0) {
    reviveTimer(this);
    this.completed = false;
    const isPaused = this.paused;
    this.paused = true;
    tick(this, time + this._delay, ~~muteCallbacks, ~~internalRender, tickModes.AUTO);
    return isPaused ? this : this.resume();
  }
  /** @return {this} */
  alternate() {
    const reversed = this._reversed;
    const count = this.iterationCount;
    const duration = this.iterationDuration;
    const iterations = count === Infinity ? floor(maxValue / duration) : count;
    this._reversed = +(this._alternate && !(iterations % 2) ? reversed : !reversed);
    if (count === Infinity) {
      this.iterationProgress = this._reversed ? 1 - this.iterationProgress : this.iterationProgress;
    } else {
      this.seek(duration * iterations - this._currentTime);
    }
    this.resetTime();
    return this;
  }
  /** @return {this} */
  play() {
    if (this._reversed) this.alternate();
    return this.resume();
  }
  /** @return {this} */
  reverse() {
    if (!this._reversed) this.alternate();
    return this.resume();
  }
  // TODO: Move all the animation / tweens / children related code to Animation / Timeline
  /** @return {this} */
  cancel() {
    if (this._hasChildren) {
      forEachChildren(this, (child) => child.cancel(), true);
    } else {
      forEachChildren(this, removeTweenSliblings);
    }
    this._cancelled = 1;
    return this.pause();
  }
  /**
   * @param  {Number} newDuration
   * @return {this}
   */
  stretch(newDuration) {
    const currentDuration = this.duration;
    const normlizedDuration = normalizeTime(newDuration);
    if (currentDuration === normlizedDuration) return this;
    const timeScale = newDuration / currentDuration;
    const isSetter = newDuration <= minValue;
    this.duration = isSetter ? minValue : normlizedDuration;
    this.iterationDuration = isSetter ? minValue : normalizeTime(this.iterationDuration * timeScale);
    this._offset *= timeScale;
    this._delay *= timeScale;
    this._loopDelay *= timeScale;
    return this;
  }
  /**
    * Cancels the timer by seeking it back to 0 and reverting the attached scroller if necessary
    * @return {this}
    */
  revert() {
    tick(this, 0, 1, 0, tickModes.AUTO);
    const ap = (
      /** @type {ScrollObserver} */
      this._autoplay
    );
    if (ap && ap.linked && ap.linked === this) ap.revert();
    return this.cancel();
  }
  /**
    * Imediatly completes the timer, cancels it and triggers the onComplete callback
    * @param  {Boolean|Number} [muteCallbacks]
    * @return {this}
    */
  complete(muteCallbacks = 0) {
    return this.seek(this.duration, muteCallbacks).cancel();
  }
  /**
   * @typedef {this & {then: null}} ResolvedTimer
   */
  /**
   * @param  {Callback<ResolvedTimer>} [callback]
   * @return Promise<this>
   */
  then(callback = noop) {
    const then = this.then;
    const onResolve = () => {
      this.then = null;
      callback(
        /** @type {ResolvedTimer} */
        this
      );
      this.then = then;
      this._resolve = noop;
    };
    return new Promise((r) => {
      this._resolve = () => r(onResolve());
      if (this.completed) this._resolve();
      return this;
    });
  }
};

// node_modules/animejs/dist/modules/core/targets.js
function getNodeList(v) {
  const n = isStr(v) ? scope.root.querySelectorAll(v) : v;
  if (n instanceof NodeList || n instanceof HTMLCollection) return n;
}
function parseTargets(targets) {
  if (isNil(targets)) return (
    /** @type {TargetsArray} */
    []
  );
  if (!isBrowser) return (
    /** @type {JSTargetsArray} */
    isArr(targets) && targets.flat(Infinity) || [targets]
  );
  if (isArr(targets)) {
    const flattened = targets.flat(Infinity);
    const parsed = [];
    for (let i = 0, l = flattened.length; i < l; i++) {
      const item = flattened[i];
      if (!isNil(item)) {
        const nodeList2 = getNodeList(item);
        if (nodeList2) {
          for (let j = 0, jl = nodeList2.length; j < jl; j++) {
            const subItem = nodeList2[j];
            if (!isNil(subItem)) {
              let isDuplicate = false;
              for (let k2 = 0, kl = parsed.length; k2 < kl; k2++) {
                if (parsed[k2] === subItem) {
                  isDuplicate = true;
                  break;
                }
              }
              if (!isDuplicate) {
                parsed.push(subItem);
              }
            }
          }
        } else {
          let isDuplicate = false;
          for (let j = 0, jl = parsed.length; j < jl; j++) {
            if (parsed[j] === item) {
              isDuplicate = true;
              break;
            }
          }
          if (!isDuplicate) {
            parsed.push(item);
          }
        }
      }
    }
    return parsed;
  }
  const nodeList = getNodeList(targets);
  if (nodeList) return (
    /** @type {DOMTargetsArray} */
    Array.from(nodeList)
  );
  return (
    /** @type {TargetsArray} */
    [targets]
  );
}
function registerTargets(targets) {
  const parsedTargetsArray = parseTargets(targets);
  const parsedTargetsLength = parsedTargetsArray.length;
  for (let i = 0; i < parsedTargetsLength; i++) {
    const target = parsedTargetsArray[i];
    if (!target[isRegisteredTargetSymbol]) {
      target[isRegisteredTargetSymbol] = true;
      const isSvgType = isSvg(target);
      const isDom = (
        /** @type {DOMTarget} */
        target.nodeType || isSvgType
      );
      if (isDom) {
        target[isDomSymbol] = true;
        target[isSvgSymbol] = isSvgType;
        target[transformsSymbol] = {};
      }
    }
  }
  return parsedTargetsArray;
}

// node_modules/animejs/dist/modules/core/units.js
var angleUnitsMap = { "deg": 1, "rad": 180 / PI, "turn": 360 };
var convertedValuesCache = {};
var convertValueUnit = (el, decomposedValue, unit, force = false) => {
  const currentUnit = decomposedValue.u;
  const currentNumber = decomposedValue.n;
  if (decomposedValue.t === valueTypes.UNIT && currentUnit === unit) {
    return decomposedValue;
  }
  const cachedKey = currentNumber + currentUnit + unit;
  const cached = convertedValuesCache[cachedKey];
  if (!isUnd(cached) && !force) {
    decomposedValue.n = cached;
  } else {
    let convertedValue;
    if (currentUnit in angleUnitsMap) {
      convertedValue = currentNumber * angleUnitsMap[currentUnit] / angleUnitsMap[unit];
    } else {
      const baseline = 100;
      const tempEl = (
        /** @type {DOMTarget} */
        el.cloneNode()
      );
      const parentNode = el.parentNode;
      const parentEl = parentNode && parentNode !== doc ? parentNode : doc.body;
      parentEl.appendChild(tempEl);
      const elStyle = tempEl.style;
      elStyle.width = baseline + currentUnit;
      const currentUnitWidth = (
        /** @type {HTMLElement} */
        tempEl.offsetWidth || baseline
      );
      elStyle.width = baseline + unit;
      const newUnitWidth = (
        /** @type {HTMLElement} */
        tempEl.offsetWidth || baseline
      );
      const factor = currentUnitWidth / newUnitWidth;
      parentEl.removeChild(tempEl);
      convertedValue = factor * currentNumber;
    }
    decomposedValue.n = convertedValue;
    convertedValuesCache[cachedKey] = convertedValue;
  }
  decomposedValue.t === valueTypes.UNIT;
  decomposedValue.u = unit;
  return decomposedValue;
};

// node_modules/animejs/dist/modules/easings/none.js
var none = (t) => t;

// node_modules/animejs/dist/modules/easings/eases/parser.js
var easeInPower = (p = 1.68) => (t) => pow(t, +p);
var easeTypes = {
  in: (easeIn) => (t) => easeIn(t),
  out: (easeIn) => (t) => 1 - easeIn(1 - t),
  inOut: (easeIn) => (t) => t < 0.5 ? easeIn(t * 2) / 2 : 1 - easeIn(t * -2 + 2) / 2,
  outIn: (easeIn) => (t) => t < 0.5 ? (1 - easeIn(1 - t * 2)) / 2 : (easeIn(t * 2 - 1) + 1) / 2
};
var halfPI = PI / 2;
var doublePI = PI * 2;
var easeInFunctions = {
  [emptyString]: easeInPower,
  Quad: easeInPower(2),
  Cubic: easeInPower(3),
  Quart: easeInPower(4),
  Quint: easeInPower(5),
  /** @type {EasingFunction} */
  Sine: (t) => 1 - cos(t * halfPI),
  /** @type {EasingFunction} */
  Circ: (t) => 1 - sqrt(1 - t * t),
  /** @type {EasingFunction} */
  Expo: (t) => t ? pow(2, 10 * t - 10) : 0,
  /** @type {EasingFunction} */
  Bounce: (t) => {
    let pow2, b = 4;
    while (t < ((pow2 = pow(2, --b)) - 1) / 11) ;
    return 1 / pow(4, 3 - b) - 7.5625 * pow((pow2 * 3 - 2) / 22 - t, 2);
  },
  /** @type {BackEasing} */
  Back: (overshoot = 1.7) => (t) => (+overshoot + 1) * t * t * t - +overshoot * t * t,
  /** @type {ElasticEasing} */
  Elastic: (amplitude = 1, period = 0.3) => {
    const a = clamp(+amplitude, 1, 10);
    const p = clamp(+period, minValue, 2);
    const s = p / doublePI * asin(1 / a);
    const e2 = doublePI / p;
    return (t) => t === 0 || t === 1 ? t : -a * pow(2, -10 * (1 - t)) * sin((1 - t - s) * e2);
  }
};
var eases = /* @__PURE__ */ (() => {
  const list = { linear: none, none };
  for (let type in easeTypes) {
    for (let name in easeInFunctions) {
      const easeIn = easeInFunctions[name];
      const easeType = easeTypes[type];
      list[type + name] = /** @type {EasingFunctionWithParams|EasingFunction} */
      name === emptyString || name === "Back" || name === "Elastic" ? (a, b) => easeType(
        /** @type {EasingFunctionWithParams} */
        easeIn(a, b)
      ) : easeType(
        /** @type {EasingFunction} */
        easeIn
      );
    }
  }
  return (
    /** @type {EasesFunctions} */
    list
  );
})();
var easesLookups = { linear: none, none };
var parseEaseString = (string) => {
  if (easesLookups[string]) return easesLookups[string];
  if (string.indexOf("(") <= -1) {
    const hasParams = easeTypes[string] || string.includes("Back") || string.includes("Elastic");
    const parsedFn = (
      /** @type {EasingFunction} */
      hasParams ? (
        /** @type {EasingFunctionWithParams} */
        eases[string]()
      ) : eases[string]
    );
    return parsedFn ? easesLookups[string] = parsedFn : none;
  } else {
    const split = string.slice(0, -1).split("(");
    const parsedFn = (
      /** @type {EasingFunctionWithParams} */
      eases[split[0]]
    );
    return parsedFn ? easesLookups[string] = parsedFn(...split[1].split(",")) : none;
  }
};
var deprecated = ["steps(", "irregular(", "linear(", "cubicBezier("];
var parseEase = (ease) => {
  if (isStr(ease)) {
    for (let i = 0, l = deprecated.length; i < l; i++) {
      if (stringStartsWith(ease, deprecated[i])) {
        console.warn(`String syntax for \`ease: "${ease}"\` has been removed from the core and replaced by importing and passing the easing function directly: \`ease: ${ease}\``);
        return none;
      }
    }
  }
  const easeFunc = isFnc(ease) ? ease : isStr(ease) ? parseEaseString(
    /** @type {String} */
    ease
  ) : none;
  return easeFunc;
};

// node_modules/animejs/dist/modules/animation/animation.js
var fromTargetObject = createDecomposedValueTargetObject();
var toTargetObject = createDecomposedValueTargetObject();
var inlineStylesStore = {};
var toFunctionStore = { func: null };
var fromFunctionStore = { func: null };
var keyframesTargetArray = [null];
var fastSetValuesArray = [null, null];
var keyObjectTarget = { to: null };
var tweenId = 0;
var JSAnimationId = 0;
var keyframes;
var key;
var generateKeyframes = (keyframes2, parameters) => {
  const properties = {};
  if (isArr(keyframes2)) {
    const propertyNames = [].concat(.../** @type {DurationKeyframes} */
    keyframes2.map((key2) => Object.keys(key2))).filter(isKey);
    for (let i = 0, l = propertyNames.length; i < l; i++) {
      const propName = propertyNames[i];
      const propArray = (
        /** @type {DurationKeyframes} */
        keyframes2.map((key2) => {
          const newKey = {};
          for (let p in key2) {
            const keyValue = (
              /** @type {TweenPropValue} */
              key2[p]
            );
            if (isKey(p)) {
              if (p === propName) {
                newKey.to = keyValue;
              }
            } else {
              newKey[p] = keyValue;
            }
          }
          return newKey;
        })
      );
      properties[propName] = /** @type {ArraySyntaxValue} */
      propArray;
    }
  } else {
    const totalDuration = (
      /** @type {Number} */
      setValue(parameters.duration, globals.defaults.duration)
    );
    const keys = Object.keys(keyframes2).map((key2) => {
      return { o: parseFloat(key2) / 100, p: keyframes2[key2] };
    }).sort((a, b) => a.o - b.o);
    keys.forEach((key2) => {
      const offset = key2.o;
      const prop = key2.p;
      for (let name in prop) {
        if (isKey(name)) {
          let propArray = (
            /** @type {Array} */
            properties[name]
          );
          if (!propArray) propArray = properties[name] = [];
          const duration = offset * totalDuration;
          let length = propArray.length;
          let prevKey = propArray[length - 1];
          const keyObj = { to: prop[name] };
          let durProgress = 0;
          for (let i = 0; i < length; i++) {
            durProgress += propArray[i].duration;
          }
          if (length === 1) {
            keyObj.from = prevKey.to;
          }
          if (prop.ease) {
            keyObj.ease = prop.ease;
          }
          keyObj.duration = duration - (length ? durProgress : 0);
          propArray.push(keyObj);
        }
      }
      return key2;
    });
    for (let name in properties) {
      const propArray = (
        /** @type {Array} */
        properties[name]
      );
      let prevEase;
      for (let i = 0, l = propArray.length; i < l; i++) {
        const prop = propArray[i];
        const currentEase = prop.ease;
        prop.ease = prevEase ? prevEase : void 0;
        prevEase = currentEase;
      }
      if (!propArray[0].duration) {
        propArray.shift();
      }
    }
  }
  return properties;
};
var JSAnimation = class extends Timer {
  /**
   * @param {TargetsParam} targets
   * @param {AnimationParams} parameters
   * @param {Timeline} [parent]
   * @param {Number} [parentPosition]
   * @param {Boolean} [fastSet=false]
   * @param {Number} [index=0]
   * @param {TargetsArray} [allTargets]
   */
  constructor(targets, parameters, parent, parentPosition, fastSet = false, index = 0, allTargets) {
    super(
      /** @type {TimerParams & AnimationParams} */
      parameters,
      parent,
      parentPosition
    );
    this._head;
    this._tail;
    ++JSAnimationId;
    const parsedTargets = registerTargets(targets);
    const targetsLength = parsedTargets.length;
    const kfParams = (
      /** @type {AnimationParams} */
      parameters.keyframes
    );
    const params = (
      /** @type {AnimationParams} */
      kfParams ? mergeObjects(generateKeyframes(
        /** @type {DurationKeyframes} */
        kfParams,
        parameters
      ), parameters) : parameters
    );
    const {
      id,
      delay,
      duration,
      ease,
      playbackEase,
      modifier,
      composition,
      onRender
    } = params;
    const animDefaults = parent ? parent.defaults : globals.defaults;
    const animEase = setValue(ease, animDefaults.ease);
    const animPlaybackEase = setValue(playbackEase, animDefaults.playbackEase);
    const parsedAnimPlaybackEase = animPlaybackEase ? parseEase(animPlaybackEase) : null;
    const hasSpring = !isUnd(
      /** @type {Spring} */
      animEase.ease
    );
    const tEasing = hasSpring ? (
      /** @type {Spring} */
      animEase.ease
    ) : setValue(ease, parsedAnimPlaybackEase ? "linear" : animDefaults.ease);
    const tDuration = hasSpring ? (
      /** @type {Spring} */
      animEase.settlingDuration
    ) : setValue(duration, animDefaults.duration);
    const tDelay = setValue(delay, animDefaults.delay);
    const tModifier = modifier || animDefaults.modifier;
    const tComposition = isUnd(composition) && targetsLength >= K ? compositionTypes.none : !isUnd(composition) ? composition : animDefaults.composition;
    const absoluteOffsetTime = this._offset + (parent ? parent._offset : 0);
    if (hasSpring) animEase.parent = this;
    let iterationDuration = NaN;
    let iterationDelay = NaN;
    let animationAnimationLength = 0;
    let shouldTriggerRender = 0;
    for (let targetIndex = 0; targetIndex < targetsLength; targetIndex++) {
      const target = parsedTargets[targetIndex];
      const ti = index || targetIndex;
      const tl = allTargets || parsedTargets;
      let lastTransformGroupIndex = NaN;
      let lastTransformGroupLength = NaN;
      for (let p in params) {
        if (isKey(p)) {
          const tweenType = getTweenType(target, p);
          const adapterProp = resolveAdapterEntry(target, p);
          const propName = sanitizePropertyName(p, target, tweenType);
          let propValue = params[p];
          const isPropValueArray = isArr(propValue);
          if (fastSet && !isPropValueArray) {
            fastSetValuesArray[0] = propValue;
            fastSetValuesArray[1] = propValue;
            propValue = fastSetValuesArray;
          }
          if (isPropValueArray) {
            const arrayLength = (
              /** @type {Array} */
              propValue.length
            );
            const isNotObjectValue = !isObj(propValue[0]);
            if (arrayLength === 2 && isNotObjectValue) {
              keyObjectTarget.to = /** @type {TweenParamValue} */
              /** @type {unknown} */
              propValue;
              keyframesTargetArray[0] = keyObjectTarget;
              keyframes = keyframesTargetArray;
            } else if (arrayLength > 2 && isNotObjectValue) {
              keyframes = [];
              propValue.forEach((v, i) => {
                if (!i) {
                  fastSetValuesArray[0] = v;
                } else if (i === 1) {
                  fastSetValuesArray[1] = v;
                  keyframes.push(fastSetValuesArray);
                } else {
                  keyframes.push(v);
                }
              });
            } else {
              keyframes = /** @type {Array.<TweenKeyValue>} */
              propValue;
            }
          } else {
            keyframesTargetArray[0] = propValue;
            keyframes = keyframesTargetArray;
          }
          let siblings = null;
          let prevTween = null;
          let firstTweenChangeStartTime = NaN;
          let lastTweenChangeEndTime = 0;
          let tweenIndex = 0;
          for (let l = keyframes.length; tweenIndex < l; tweenIndex++) {
            const keyframe = keyframes[tweenIndex];
            if (isObj(keyframe)) {
              key = keyframe;
            } else {
              keyObjectTarget.to = /** @type {TweenParamValue} */
              keyframe;
              key = keyObjectTarget;
            }
            toFunctionStore.func = null;
            fromFunctionStore.func = null;
            const computedComposition = getFunctionValue(setValue(key.composition, tComposition), target, ti, tl, null, null);
            const tweenComposition = isNum(computedComposition) ? computedComposition : compositionTypes[computedComposition];
            if (!siblings && tweenComposition !== compositionTypes.none) siblings = getTweenSiblings(target, propName);
            const tailTween = siblings ? siblings._tail : null;
            const prevSiblingTween = parent && tailTween && tailTween.parent.parent === parent ? tailTween : prevTween;
            const computedToValue = getFunctionValue(key.to, target, ti, tl, toFunctionStore, prevSiblingTween);
            let tweenToValue;
            if (isObj(computedToValue) && !isUnd(computedToValue.to)) {
              key = computedToValue;
              tweenToValue = computedToValue.to;
            } else {
              tweenToValue = computedToValue;
            }
            const tweenFromValue = getFunctionValue(key.from, target, ti, tl, fromFunctionStore, prevSiblingTween);
            const easeToParse = key.ease || tEasing;
            const easeFunctionResult = getFunctionValue(easeToParse, target, ti, tl, null, prevSiblingTween);
            const keyEasing = isFnc(easeFunctionResult) || isStr(easeFunctionResult) ? easeFunctionResult : easeToParse;
            const hasSpring2 = !isUnd(keyEasing) && !isUnd(
              /** @type {Spring} */
              keyEasing.ease
            );
            const tweenEasing = hasSpring2 ? (
              /** @type {Spring} */
              keyEasing.ease
            ) : keyEasing;
            const tweenDuration = hasSpring2 ? (
              /** @type {Spring} */
              keyEasing.settlingDuration
            ) : getFunctionValue(setValue(key.duration, l > 1 ? getFunctionValue(tDuration, target, ti, tl, null, prevSiblingTween) / l : tDuration), target, ti, tl, null, prevSiblingTween);
            const tweenDelay = getFunctionValue(setValue(key.delay, !tweenIndex ? tDelay : 0), target, ti, tl, null, prevSiblingTween);
            const tweenModifier = key.modifier || tModifier;
            const hasFromvalue = !isUnd(tweenFromValue);
            const hasToValue = !isUnd(tweenToValue);
            const isFromToArray = isArr(tweenToValue);
            const isFromToValue = isFromToArray || hasFromvalue && hasToValue;
            const tweenUpdateStartLocal = prevTween ? lastTweenChangeEndTime : 0;
            const tweenStartTime = prevTween ? lastTweenChangeEndTime + tweenDelay : tweenDelay;
            const absoluteStartTime = round(absoluteOffsetTime + tweenStartTime, 12);
            const absoluteUpdateStartTime = round(absoluteOffsetTime + tweenUpdateStartLocal, 12);
            if (!shouldTriggerRender && (hasFromvalue || isFromToArray)) shouldTriggerRender = 1;
            let prevSibling = prevTween;
            if (tweenComposition !== compositionTypes.none) {
              let nextSibling = siblings._head;
              while (nextSibling && nextSibling._absoluteStartTime <= absoluteStartTime) {
                if (!nextSibling._isOverridden) prevSibling = nextSibling;
                nextSibling = nextSibling._nextRep;
                if (nextSibling && nextSibling._absoluteStartTime >= absoluteStartTime) {
                  while (nextSibling) {
                    overrideTween(nextSibling);
                    nextSibling = nextSibling._nextRep;
                  }
                }
              }
            }
            if (isFromToValue) {
              decomposeRawValue(isFromToArray ? getFunctionValue(tweenToValue[0], target, ti, tl, fromFunctionStore, prevSiblingTween) : tweenFromValue, fromTargetObject);
              decomposeRawValue(isFromToArray ? getFunctionValue(tweenToValue[1], target, ti, tl, toFunctionStore, prevSiblingTween) : tweenToValue, toTargetObject);
              const originalValue = getOriginalAnimatableValue(target, propName, tweenType, inlineStylesStore);
              if (fromTargetObject.t === valueTypes.NUMBER) {
                if (prevSibling) {
                  if (prevSibling._valueType === valueTypes.UNIT) {
                    fromTargetObject.t = valueTypes.UNIT;
                    fromTargetObject.u = prevSibling._unit;
                  }
                } else {
                  decomposeRawValue(
                    originalValue,
                    decomposedOriginalValue
                  );
                  if (decomposedOriginalValue.t === valueTypes.UNIT) {
                    fromTargetObject.t = valueTypes.UNIT;
                    fromTargetObject.u = decomposedOriginalValue.u;
                  }
                }
              }
            } else {
              if (hasToValue) {
                decomposeRawValue(tweenToValue, toTargetObject);
              } else {
                if (prevTween) {
                  decomposeTweenValue(prevTween, toTargetObject);
                } else {
                  decomposeRawValue(parent && prevSibling && prevSibling.parent.parent === parent ? prevSibling._value : getOriginalAnimatableValue(target, propName, tweenType, inlineStylesStore), toTargetObject);
                }
              }
              if (hasFromvalue) {
                decomposeRawValue(tweenFromValue, fromTargetObject);
              } else {
                if (prevTween) {
                  decomposeTweenValue(prevTween, fromTargetObject);
                } else {
                  decomposeRawValue(parent && prevSibling && prevSibling.parent.parent === parent ? prevSibling._value : getOriginalAnimatableValue(target, propName, tweenType, inlineStylesStore), fromTargetObject);
                }
              }
            }
            if (fromTargetObject.o) {
              fromTargetObject.n = getRelativeValue(
                !prevSibling ? decomposeRawValue(
                  getOriginalAnimatableValue(target, propName, tweenType, inlineStylesStore),
                  decomposedOriginalValue
                ).n : prevSibling._toNumber,
                fromTargetObject.n,
                fromTargetObject.o
              );
            }
            if (toTargetObject.o) {
              toTargetObject.n = getRelativeValue(fromTargetObject.n, toTargetObject.n, toTargetObject.o);
            }
            if (fromTargetObject.t !== toTargetObject.t) {
              if (fromTargetObject.t === valueTypes.COMPLEX || toTargetObject.t === valueTypes.COMPLEX) {
                const complexValue = fromTargetObject.t === valueTypes.COMPLEX ? fromTargetObject : toTargetObject;
                const notComplexValue = fromTargetObject.t === valueTypes.COMPLEX ? toTargetObject : fromTargetObject;
                notComplexValue.t = valueTypes.COMPLEX;
                notComplexValue.s = cloneArray(complexValue.s);
                notComplexValue.d = complexValue.d.map(() => notComplexValue.n);
              } else if (fromTargetObject.t === valueTypes.UNIT || toTargetObject.t === valueTypes.UNIT) {
                const unitValue = fromTargetObject.t === valueTypes.UNIT ? fromTargetObject : toTargetObject;
                const notUnitValue = fromTargetObject.t === valueTypes.UNIT ? toTargetObject : fromTargetObject;
                notUnitValue.t = valueTypes.UNIT;
                notUnitValue.u = unitValue.u;
              } else if (fromTargetObject.t === valueTypes.COLOR || toTargetObject.t === valueTypes.COLOR) {
                const colorValue = fromTargetObject.t === valueTypes.COLOR ? fromTargetObject : toTargetObject;
                const notColorValue = fromTargetObject.t === valueTypes.COLOR ? toTargetObject : fromTargetObject;
                notColorValue.t = valueTypes.COLOR;
                notColorValue.d = colorValue.d.map(() => 0);
              }
            }
            if (fromTargetObject.u !== toTargetObject.u) {
              let valueToConvert = toTargetObject.u ? fromTargetObject : toTargetObject;
              valueToConvert = convertValueUnit(
                /** @type {DOMTarget} */
                target,
                valueToConvert,
                toTargetObject.u ? toTargetObject.u : fromTargetObject.u,
                false
              );
            }
            if (toTargetObject.d && fromTargetObject.d && toTargetObject.d.length !== fromTargetObject.d.length) {
              const longestValue = fromTargetObject.d.length > toTargetObject.d.length ? fromTargetObject : toTargetObject;
              const shortestValue = longestValue === fromTargetObject ? toTargetObject : fromTargetObject;
              shortestValue.d = longestValue.d.map((_, i) => isUnd(shortestValue.d[i]) ? 0 : shortestValue.d[i]);
              shortestValue.s = cloneArray(longestValue.s);
            }
            const tweenUpdateDuration = round(+tweenDuration || minValue, 12);
            let inlineValue = inlineStylesStore[propName];
            if (!isNil(inlineValue)) inlineStylesStore[propName] = null;
            const tweenSetter = adapterProp ? adapterProp.set : null;
            lastTweenChangeEndTime = round(tweenStartTime + tweenUpdateDuration, 12);
            const fromD = fromTargetObject.d;
            const toD = toTargetObject.d;
            const toS = toTargetObject.s;
            const tween = {
              parent: this,
              id: tweenId++,
              property: propName,
              target,
              _value: null,
              _toFunc: toFunctionStore.func,
              _fromFunc: fromFunctionStore.func,
              _ease: parseEase(tweenEasing),
              _fromNumbers: fromD ? cloneArray(fromD) : emptyArray,
              _toNumbers: toD ? cloneArray(toD) : emptyArray,
              _strings: toS ? cloneArray(toS) : emptyArray,
              _fromNumber: fromTargetObject.n,
              _toNumber: toTargetObject.n,
              _numbers: fromD ? cloneArray(fromD) : emptyArray,
              // For additive tween and animatables
              _number: fromTargetObject.n,
              // For additive tween and animatables
              _unit: toTargetObject.u,
              _modifier: tweenModifier,
              _currentTime: 0,
              _startTime: tweenStartTime,
              _delay: +tweenDelay,
              _updateDuration: tweenUpdateDuration,
              _changeDuration: tweenUpdateDuration,
              _absoluteStartTime: absoluteStartTime,
              _absoluteUpdateStartTime: absoluteUpdateStartTime,
              _absoluteEndTime: round(absoluteOffsetTime + lastTweenChangeEndTime, 12),
              _hasFromValue: hasFromvalue || isFromToArray ? 1 : 0,
              // NOTE: Investigate bit packing to stores ENUM / BOOL
              _tweenType: tweenType,
              _setter: tweenSetter,
              _valueType: toTargetObject.t,
              _composition: tweenComposition,
              _isOverlapped: 0,
              _isOverridden: 0,
              _renderTransforms: 0,
              _inlineValue: inlineValue,
              _prevRep: null,
              // For replaced tween
              _nextRep: null,
              // For replaced tween
              _prevAdd: null,
              // For additive tween
              _nextAdd: null,
              // For additive tween
              _prev: null,
              _next: null
            };
            if (tweenComposition !== compositionTypes.none) {
              composeTween(tween, siblings);
            }
            const vt = tween._valueType;
            if (vt === valueTypes.COMPLEX) {
              tween._value = composeComplexValue(tween, 1, -1);
            } else if (vt === valueTypes.UNIT) {
              tween._value = `${tweenModifier(tween._toNumber)}${tween._unit}`;
            } else if (vt === valueTypes.COLOR) {
              const d = toTargetObject.d;
              tween._value = `rgba(${round(d[0], 0)},${round(d[1], 0)},${round(d[2], 0)},${d[3]})`;
            } else {
              tween._value = tweenModifier(tween._toNumber);
            }
            if (isNaN(firstTweenChangeStartTime)) {
              firstTweenChangeStartTime = tween._startTime;
            }
            prevTween = tween;
            animationAnimationLength++;
            addChild(this, tween);
          }
          if (isNaN(iterationDelay) || firstTweenChangeStartTime < iterationDelay) {
            iterationDelay = firstTweenChangeStartTime;
          }
          if (isNaN(iterationDuration) || lastTweenChangeEndTime > iterationDuration) {
            iterationDuration = lastTweenChangeEndTime;
          }
          if (tweenType === tweenTypes.TRANSFORM) {
            lastTransformGroupIndex = animationAnimationLength - tweenIndex;
            lastTransformGroupLength = animationAnimationLength;
          }
        }
      }
      if (!isNaN(lastTransformGroupIndex)) {
        let i = 0;
        forEachChildren(this, (tween) => {
          if (i >= lastTransformGroupIndex && i < lastTransformGroupLength) {
            tween._renderTransforms = 1;
            if (tween._composition === compositionTypes.blend) {
              forEachChildren(additive.animation, (additiveTween) => {
                if (additiveTween.id === tween.id) {
                  additiveTween._renderTransforms = 1;
                }
              });
            }
          }
          i++;
        });
      }
    }
    if (!targetsLength) {
      console.warn(`No target found. Make sure the element you're trying to animate is accessible before creating your animation.`);
    }
    if (iterationDelay) {
      forEachChildren(this, (tween) => {
        if (!(tween._startTime - tween._delay)) {
          tween._delay -= iterationDelay;
        }
        tween._startTime -= iterationDelay;
      });
      iterationDuration -= iterationDelay;
    } else {
      iterationDelay = 0;
    }
    if (!iterationDuration) {
      iterationDuration = minValue;
      this.iterationCount = 0;
    }
    this.targets = parsedTargets;
    this.id = !isUnd(id) ? id : JSAnimationId;
    this.duration = iterationDuration === minValue ? minValue : clampInfinity((iterationDuration + this._loopDelay) * this.iterationCount - this._loopDelay) || minValue;
    this.onRender = onRender || animDefaults.onRender;
    this._ease = parsedAnimPlaybackEase;
    this._delay = iterationDelay;
    this.iterationDuration = iterationDuration;
    if (!this._autoplay && shouldTriggerRender) this.onRender(this);
  }
  /**
   * @param  {Number} newDuration
   * @return {this}
   */
  stretch(newDuration) {
    const currentDuration = this.duration;
    if (currentDuration === normalizeTime(newDuration)) return this;
    const timeScale = newDuration / currentDuration;
    forEachChildren(this, (tween) => {
      tween._updateDuration = normalizeTime(tween._updateDuration * timeScale);
      tween._changeDuration = normalizeTime(tween._changeDuration * timeScale);
      tween._currentTime *= timeScale;
      tween._delay *= timeScale;
      tween._startTime *= timeScale;
      tween._absoluteStartTime *= timeScale;
      tween._absoluteUpdateStartTime *= timeScale;
      tween._absoluteEndTime *= timeScale;
    });
    return super.stretch(newDuration);
  }
  /**
   * @return {this}
   */
  refresh() {
    forEachChildren(this, (tween) => {
      const toFunc = tween._toFunc;
      const fromFunc = tween._fromFunc;
      if (toFunc || fromFunc) {
        if (fromFunc) {
          decomposeRawValue(fromFunc(), fromTargetObject);
          if (fromTargetObject.u !== tween._unit && tween.target[isDomSymbol]) {
            convertValueUnit(
              /** @type {DOMTarget} */
              tween.target,
              fromTargetObject,
              tween._unit,
              true
            );
          }
          tween._fromNumbers = cloneArray(fromTargetObject.d);
          tween._fromNumber = fromTargetObject.n;
        } else if (toFunc) {
          decomposeRawValue(getOriginalAnimatableValue(tween.target, tween.property, tween._tweenType), decomposedOriginalValue);
          tween._fromNumbers = cloneArray(decomposedOriginalValue.d);
          tween._fromNumber = decomposedOriginalValue.n;
        }
        if (toFunc) {
          decomposeRawValue(toFunc(), toTargetObject);
          tween._toNumbers = cloneArray(toTargetObject.d);
          tween._strings = cloneArray(toTargetObject.s);
          tween._toNumber = toTargetObject.o ? getRelativeValue(tween._fromNumber, toTargetObject.n, toTargetObject.o) : toTargetObject.n;
        }
      }
    });
    if (this.duration === minValue) this.restart();
    return this;
  }
  /**
   * Cancel the animation and revert all the values affected by this animation to their original state
   * @return {this}
   */
  revert() {
    super.revert();
    return revertValues(this);
  }
  /**
   * @typedef {this & {then: null}} ResolvedJSAnimation
   */
  /**
   * @param  {Callback<ResolvedJSAnimation>} [callback]
   * @return Promise<this>
   */
  then(callback) {
    return super.then(callback);
  }
};
var animate = (targets, parameters) => {
  if (globals.editor) {
    return globals.editor.addAnimation(targets, parameters);
  } else {
    return new JSAnimation(targets, parameters, null, 0, false).init();
  }
};

// frontend/source.js
var xe = '<div align="center">\r\n\r\n<img src="docs/assets/banner.svg" alt="OffensIA Scanner: requisi\xE7\xF5es analisadas at\xE9 gerar evid\xEAncias" width="100%">\r\n\r\n# OffensIA Scanner\r\n\r\n### Scanner web e API para Caido com escopo, limites e evid\xEAncias\r\n\r\n![Vers\xE3o](https://img.shields.io/badge/vers%C3%A3o-2.0.12%20em%20teste-EA6B24?style=flat-square) ![Caido](https://img.shields.io/badge/plataforma-Caido-26364A?style=flat-square) ![Distribui\xE7\xE3o](https://img.shields.io/badge/distribui%C3%A7%C3%A3o-pacote%20compilado-26364A?style=flat-square)\r\n\r\n[Instalar](#instala\xE7\xE3o-r\xE1pida) \xB7 [Usar](#fluxo-de-uso) \xB7 [Checks](docs/COVERAGE.md) \xB7 [Documenta\xE7\xE3o](#documenta\xE7\xE3o)\r\n\r\n</div>\r\n\r\nO **OffensIA Scanner 2.0.12** analisa respostas interceptadas por checks passivos e executa checks ativos sob demanda a partir de requests salvas no Caido. O passivo destaca no HTTP History a request original que produziu um achado. Antes de cada scan ativo, voc\xEA escolhe os checks; crawling e descoberta por wordlist come\xE7am desligados. Java4Shell e Spring4Shell t\xEAm detec\xE7\xF5es passivas separadas; a prova de JSP pertence somente a Spring4Shell e exige opt-in pr\xF3prio. O Dashboard mostra scans ativos em andamento, contagem de informativos e vulnerabilidades confirmadas por severidade. Findings separa possibilidades, observa\xE7\xF5es informativas e vulnerabilidades confirmadas, agrupa achados repetidos por host e lista as chamadas afetadas. O bot\xE3o de investiga\xE7\xE3o abre etapas pr\xF3prias do achado: para JSF, prova DNS na POST original e, ap\xF3s callback confirmado na mesma request, prova de comando com opt-in; para Spring4Shell, prova JSP com opt-in; os Findings nativos confirmados tamb\xE9m s\xE3o agrupados por host no reporter. Logs relaciona as chamadas feitas pelos checks. A aba Setup configura a zona OOB usada pelos m\xF3dulos ativos com callback DNS. Esta vers\xE3o \xE9 derivada do ZIP 2.0.1 recebido. Consulte [o conte\xFAdo dispon\xEDvel para manuten\xE7\xE3o](docs/DEVELOPMENT.md).\r\n\r\n> Execute checks ativos somente em alvos para os quais voc\xEA tenha autoriza\xE7\xE3o. Achados sem prova reproduzida s\xE3o possibilidades informativas; a prova JSP confirmada exige revis\xE3o do impacto e limpeza no servidor.\r\n\r\n## Instala\xE7\xE3o r\xE1pida\r\n\r\n1. Baixe [`dist/offensia-scanner-v2.0.12.zip`](dist/offensia-scanner-v2.0.12.zip). A [documenta\xE7\xE3o completa tamb\xE9m est\xE1 dispon\xEDvel em ZIP](dist/offensia-scanner-documentation-v2.0.12.zip). A [release 2.0.1](https://github.com/eep0x10/offensia-scanner/releases/tag/v2.0.1) preserva o pacote original.\r\n2. No Caido, abra **Plugins \u2192 Install Package** e selecione o ZIP.\r\n3. Configure o scope no projeto do Caido antes de monitorar ou iniciar scans.\r\n4. Abra **OffensIA Scanner \u2192 Scan** e escolha o perfil. No menu da request, selecione as a\xE7\xF5es desta execu\xE7\xE3o antes de iniciar. A aba **Checks** controla quais ficam dispon\xEDveis.\r\n\r\nO [guia de instala\xE7\xE3o](docs/INSTALL.md) detalha perfis, controles e solu\xE7\xE3o de problemas. A compatibilidade com uma vers\xE3o espec\xEDfica do Caido ainda precisa de valida\xE7\xE3o em instala\xE7\xE3o real.\r\n\r\n## Fluxo de uso\r\n\r\n| Etapa | A\xE7\xE3o | Resultado |\r\n| :--- | :--- | :--- |\r\n| Preparar | Definir o scope do projeto | Delimita requests eleg\xEDveis |\r\n| Observar | Navegar pelo proxy em escopo | Executa checks passivos quando habilitados e destaca requests com achados no HTTP History |\r\n| Testar | Clicar com o bot\xE3o direito em uma request salva e escolher **Plugins \u2192 OffensIA Scanner \u2192 Scan with OffensIA** | Abre a sele\xE7\xE3o de checks; nada \xE9 marcado automaticamente |\r\n| Acompanhar | Abrir **Dashboard** e **Logs** | Mostra scans em andamento, gr\xE1fico de vulnerabilidades confirmadas e chamadas ativas/passivas |\r\n| Revisar | Abrir **Findings** | Separa possibilidades, informativos e vulnerabilidades confirmadas; agrupa cookies SameSite por host e permite confirmar suspeitas com prova |\r\n\r\nUma request em rascunho precisa ser enviada ou salva antes do scan; o plugin usa a vers\xE3o registrada no Caido. **Pause**, **Resume** e **Stop** atuam entre etapas e requests: uma request j\xE1 enviada pode terminar depois de Stop.\r\n\r\n### Crit\xE9rios de classifica\xE7\xE3o\r\n\r\n**Informativo** registra um fato sem evid\xEAncia de falha explor\xE1vel, como n\xFAmero de telefone ou coment\xE1rio no c\xF3digo fonte. **Possibilidade** registra uma condi\xE7\xE3o que merece valida\xE7\xE3o, mas ainda n\xE3o demonstra impacto. Esses dois grupos mant\xEAm severidade `info` no Caido. **Vulnerabilidade confirmada** requer prova autom\xE1tica reproduzida pelo check ou confirma\xE7\xE3o manual com evid\xEAncia de impacto; somente ent\xE3o recebe severidade baixa, m\xE9dia, alta ou cr\xEDtica e vai aos Findings nativos.\r\n\r\nCORS com origem refletida e credenciais \xE9 uma possibilidade de severidade sugerida m\xE9dia: \xE9 preciso demonstrar leitura de resposta sens\xEDvel com sess\xE3o autenticada no navegador. `Access-Control-Allow-Origin: *` com credenciais n\xE3o prova vazamento, pois o navegador bloqueia a leitura credenciada. Falta de prote\xE7\xE3o contra clickjacking \xE9 possibilidade baixa somente em HTML; uma a\xE7\xE3o sens\xEDvel em frame precisa ser reproduzida. Headers de seguran\xE7a ausentes s\xE3o sinais de endurecimento, n\xE3o prova de explora\xE7\xE3o. O check de SameSite apresenta uma \xFAnica possibilidade por host, com nomes dos cookies e todas as chamadas afetadas; aus\xEAncia do atributo pode receber `Lax` por padr\xE3o em navegadores modernos. Uma falha CSRF requer prova independente. Valores de cookies n\xE3o s\xE3o exibidos nesse agrupamento.\r\n\r\n**Ver no History** filtra a request original por ID no HTTP History. Requests geradas pelo plugin continuam dispon\xEDveis em Search com a origem Plugin habilitada.\r\n\r\n### Cores no HTTP History\r\n\r\n| Cor | Significado |\r\n| :--- | :--- |\r\n| Cinza | Possibilidade ou informa\xE7\xE3o ainda sem confirma\xE7\xE3o |\r\n| Azul | Vulnerabilidade confirmada de criticidade baixa |\r\n| Amarelo | Vulnerabilidade confirmada de criticidade m\xE9dia |\r\n| Vermelho | Vulnerabilidade confirmada de criticidade alta |\r\n| Roxo | Vulnerabilidade confirmada de criticidade cr\xEDtica |\r\n\r\nSe uma request tiver mais de um achado, prevalece a maior criticidade confirmada. A cor \xE9 aplicada \xE0 **request original interceptada**, n\xE3o \xE0s requests enviadas pelos checks. A confirma\xE7\xE3o manual de um achado passivo atualiza a cor; limpar o painel do plugin n\xE3o remove destaques j\xE1 gravados no projeto do Caido. Veja [opera\xE7\xE3o](docs/INSTALL.md).\r\n\r\n### Findings nativos por host\r\n\r\nAp\xF3s confirma\xE7\xE3o manual com prova ou prova autom\xE1tica reproduzida, o plugin publica a vulnerabilidade nos Findings do Caido com o reporter `OffensIA Scanner \xB7 host`. Nomes de host equivalentes, inclusive diferen\xE7as de mai\xFAsculas e ponto final, entram no mesmo grupo; subdom\xEDnios distintos ficam em grupos separados. Possibilidades informativas continuam apenas no painel do plugin. Findings criados antes da vers\xE3o 2.0.5 mant\xEAm o reporter que j\xE1 foi salvo; a [API de backend de Findings](https://developer.caido.io/plugins/reference/sdks/backend/findings) n\xE3o oferece atualiza\xE7\xE3o de achados existentes.\r\n\r\nNa aba **Findings** do plugin, cada categoria mostra os hosts em grupos expans\xEDveis com a quantidade de achados. A lista de chamadas do detalhe tem rolagem pr\xF3pria e mant\xE9m o caminho completo no tooltip; a confirma\xE7\xE3o manual usa op\xE7\xF5es de criticidade sempre vis\xEDveis. O primeiro grupo abre inicialmente; os demais podem ser abertos sob demanda. Selecionar um achado mant\xE9m seu grupo aberto e mostra a prova no painel de detalhes.\r\n\r\n### Java4Shell e nginx2root: triagem passiva\r\n\r\nDo [PR #3](https://github.com/eep0x10/offensia-scanner/pull/3), foram adaptados dois checks sem tr\xE1fego adicional. `java4shell-detection` (CVE-2026-114938) correlaciona um sinal de aplica\xE7\xE3o Java com uma entrada Base64 observada, como autentica\xE7\xE3o Basic ou par\xE2metro SAML. O resultado \xE9 **informativo**, pois HTTP n\xE3o revela a vers\xE3o exata do OpenJDK, CPU nem o caminho de decodifica\xE7\xE3o. `nginx2root-detection` (CVE-2026-123007) compara o banner `Server` com faixas upstream afetadas; backports e configura\xE7\xE3o HTTP/2 tamb\xE9m n\xE3o s\xE3o verific\xE1veis por esse banner. Nenhum envia payload de corrup\xE7\xE3o de mem\xF3ria. Veja [a revis\xE3o do PR](docs/PR3-REVIEW.md) e [cobertura](docs/COVERAGE.md).\r\n\r\n### Spring4Shell (CVE-2022-22965)\r\n\r\nO check **Spring4Shell Passive Watch** observa par\xE2metros `class.module.classLoader` em query e formul\xE1rios. Uma correspond\xEAncia aparece em **Possibilidades** e colore a request original de cinza. Um nome de par\xE2metro, erro ou vers\xE3o exposta n\xE3o comprova explora\xE7\xE3o; o [aviso oficial do Spring](https://spring.io/security/cve-2022-22965/) descreve as condi\xE7\xF5es de JDK, container, WAR e vers\xE3o afetada.\r\n\r\nPara uma prova autorizada, selecione **Spring4Shell JSP Proof** no di\xE1logo do scan e marque separadamente **Permitir prova Spring4Shell com grava\xE7\xE3o de JSP**. O bot\xE3o **Marcar vis\xEDveis** n\xE3o escolhe esse check. A PoC tenta escrever um JSP que imprime apenas um marcador exclusivo e se remove; n\xE3o aceita comandos. S\xF3 um retorno HTTP 200 com o marcador esperado produz vulnerabilidade confirmada. A t\xE9cnica altera temporariamente o AccessLogValve e a restaura\xE7\xE3o usa valores comuns do Tomcat, que podem sobrescrever configura\xE7\xE3o customizada. Verifique e restaure os logs e remova o JSP se permanecer. Consulte [opera\xE7\xE3o](docs/INSTALL.md) e [privacidade/seguran\xE7a](docs/SECURITY.md).\r\n\r\n## O que o pacote cont\xE9m\r\n\r\n```text\r\nmanifest.json                   Metadados e entrypoints do Caido\r\nbackend/index.js                Backend compilado e registro de 58 checks\r\nfrontend/index.js               Interface compilada e texto de Ajuda embutido\r\nTHIRD-PARTY-NOTICES.md          Licen\xE7a da depend\xEAncia inclu\xEDda no frontend\r\ndist/offensia-scanner-v2.0.1.zip Baseline original, preservado\r\ndist/offensia-scanner-v2.0.12.zip Pacote candidato gerado pelo build\r\ndocs/                           Guias deste reposit\xF3rio\r\n```\r\n\r\nO ZIP original **n\xE3o inclui** o monorepo TypeScript, testes ou lockfile citados em seu README antigo. Para esta vers\xE3o, o frontend foi reconstru\xEDdo a partir do bundle 2.0.1, com Anime.js, e um build verific\xE1vel foi adicionado ao reposit\xF3rio. O backend ainda \xE9 editado no bundle derivado. Execute `npm ci`, `npm test` e `npm run build` para produzir o pacote 2.0.12. Veja [limita\xE7\xF5es e proveni\xEAncia](docs/DEVELOPMENT.md).\r\n\r\n## Seguran\xE7a e limites\r\n\r\n- O backend confere o scope antes do scan ativo e ao enviar requests dos checks. O crawler limita a origem e o volume por perfil. Veja [arquitetura](docs/ARCHITECTURE.md).\r\n- Os seis perfis s\xE3o Passivo, Leve, M\xE9dio, Agressivo, Try Harder e Bug Bounty. Os cinco perfis ativos t\xEAm tetos internos de 600 a 10.000 requests. Nenhum check ativo roda sem escolha por execu\xE7\xE3o. Crawling e wordlist s\xE3o op\xE7\xF5es independentes e desligadas ao abrir. Veja [opera\xE7\xE3o](docs/INSTALL.md).\r\n- Probes opcionais de SQLi em login POST come\xE7am desligados e podem provocar rate limit ou bloqueio de conta.\r\n- Todo sinal sem confirma\xE7\xE3o, inclusive paths ocultos, arquivos, senhas, secrets, `jsf_tree` e par\xE2metros Spring4Shell, aparece como **Informativo** apenas no painel do plugin. O envio ao Findings nativo do Caido requer confirma\xE7\xE3o manual documentada ou prova autom\xE1tica reproduzida. A PoC Spring4Shell e as provas JSF DNS/RCE podem marcar prova autom\xE1tica ap\xF3s opt-in e callback verificado; confira [limites](docs/ARCHITECTURE.md).\r\n- Findings de dados sens\xEDveis podem guardar **valores completos** no painel do plugin e, quando confirmados, no projeto do Caido e em exports. Restrinja acesso e saneie material antes de compartilhar. Veja [privacidade](docs/SECURITY.md).\r\n- Marcadores de serializa\xE7\xE3o, tokens, paths e respostas diferentes s\xE3o hip\xF3teses; valide e contextualize o impacto.\r\n- Requests geradas pelo plugin ficam em **Search \u2192 Advanced \u2192 Source \u2192 Plugin**; essa origem vem desmarcada por padr\xE3o. No teste isolado com Caido 0.59.1, elas n\xE3o apareceram no **HTTP History**. Veja [opera\xE7\xE3o](docs/INSTALL.md).\r\n- As cores do HTTP History usam o metadado nativo da request via GraphQL do Caido 0.59.1. Altera\xE7\xF5es futuras nessa API podem interromper os destaques sem impedir a detec\xE7\xE3o dos achados.\r\n\r\n## Documenta\xE7\xE3o\r\n\r\n| Guia | Conte\xFAdo |\r\n| :--- | :--- |\r\n| [Instala\xE7\xE3o e opera\xE7\xE3o](docs/INSTALL.md) | Instala\xE7\xE3o, perfis, fluxo e erros comuns |\r\n| [Cobertura](docs/COVERAGE.md) | 58 checks registrados e interpreta\xE7\xE3o |\r\n| [Setup OOB](docs/OOB-SETUP.md) | Dom\xEDnio DNS, API de callbacks e provas JSF |\r\n| [Revis\xE3o do PR #3](docs/PR3-REVIEW.md) | Integra\xE7\xE3o seletiva e limites dos checks recebidos |\r\n| [Arquitetura](docs/ARCHITECTURE.md) | Componentes, APIs internas, estado e dados |\r\n| [Seguran\xE7a e privacidade](docs/SECURITY.md) | Autoriza\xE7\xE3o, tr\xE1fego, reten\xE7\xE3o e publica\xE7\xE3o |\r\n| [Desenvolvimento](docs/DEVELOPMENT.md) | Artefato, valida\xE7\xE3o e fonte edit\xE1vel |\r\n| [Mudan\xE7as](CHANGELOG.md) | Hist\xF3rico verific\xE1vel do pacote recebido |\r\n| [Contribui\xE7\xE3o](CONTRIBUTING.md) | Propostas, testes e autoria |\r\n\r\n## Autoria\r\n\r\n- **Renato Borbolla** \u2014 autor identificado no manifesto do pacote 2.0.1 recebido; [site](https://renatoborbolla.com) \xB7 [e-mail](mailto:borbolla@simulacaoadversarial.com).\r\n- **Eric Evideira Paulo** \u2014 coautor da evolu\xE7\xE3o e manuten\xE7\xE3o deste reposit\xF3rio privado.\r\n\r\nO manifesto do Caido tem um \xFAnico campo `author.name`; ele apresenta os dois nomes. O pacote original n\xE3o traz uma licen\xE7a de reutiliza\xE7\xE3o; consulte os autores antes de redistribuir ou relicenciar fora do uso autorizado.\r\n';
var he = '# Hist\xF3rico\r\n\r\n## 2.0.12 \u2014 em teste\r\n\r\n- **Investigar ativamente este achado** abre uma investiga\xE7\xE3o dirigida ao check, em vez da sele\xE7\xE3o gen\xE9rica de m\xF3dulos. Mostra as requests originais do grupo que continuam em scope e informa quais s\xE3o aptas para cada etapa.\r\n- JSF: triagem GET opcional, prova URLDNS por POST com `jsf_tree_64` e prova de comando CC6 somente ap\xF3s DNS confirmado na mesma request, com opt-in separado. Cada clique inicia apenas a etapa escolhida; crawling e wordlist ficam desligados.\r\n- Spring4Shell: a a\xE7\xE3o dirige \xE0 prova JSP j\xE1 existente e exige consentimento expl\xEDcito para a escrita. Outros sinais sem m\xF3dulo profundo n\xE3o mostram esse bot\xE3o.\r\n- Testes sint\xE9ticos cobrem a sele\xE7\xE3o por achado, request e etapa, bem como os bloqueios de RCE e JSP. Nenhum alvo real foi testado nesta revis\xE3o.\r\n\r\n\r\n## 2.0.11 \u2014 em teste\r\n\r\n- Corrige o espa\xE7amento da aba Findings com colunas proporcionais e passagem para coluna \xFAnica quando a \xE1rea do plugin fica estreita.\r\n- Mant\xE9m cada chamada e o bot\xE3o **Ver no History** na mesma linha. Paths longos s\xE3o abreviados visualmente, preservados no tooltip e na navega\xE7\xE3o; a lista de chamadas tem rolagem pr\xF3pria.\r\n- Organiza os cart\xF5es de achado em linhas de status, t\xEDtulo/contagem e localiza\xE7\xE3o; melhora a quebra em larguras pequenas.\r\n- Substitui o menu nativo de criticidade por quatro op\xE7\xF5es de r\xE1dio acess\xEDveis, sem sobrepor a prova e o bot\xE3o de confirma\xE7\xE3o.\r\n- Validado no harness com descri\xE7\xE3o longa e quatro chamadas, em desktop e 390px. O pacote ainda requer valida\xE7\xE3o instalado no Caido.\r\n\r\n\r\n## 2.0.10 \u2014 em teste\r\n\r\n- Separa possibilidades, observa\xE7\xF5es informativas e vulnerabilidades confirmadas no painel e no Dashboard; elimina a contagem duplicada de possibilidades como informativos.\r\n- Agrupa todos os cookies SameSite de um host em um \xFAnico achado, preserva cada cookie e request afetada sem expor o valor. Descri\xE7\xF5es Markdown s\xE3o renderizadas no detalhe.\r\n- Corrige **Ver no History** com a rota nativa `HTTPHistory` e filtro pelo ID original. Evita redesenhar Findings sem mudan\xE7as, compacta o cabe\xE7alho fora do Dashboard e melhora a quebra de cart\xF5es.\r\n- Reclassifica CORS, clickjacking, CSP e headers de seguran\xE7a como sinais condicionados \xE0 prova de impacto; n\xE3o trata telefonemas ou coment\xE1rios de c\xF3digo como vulnerabilidades. Uma origem CORS refletida sem credenciais permanece informativa; wildcard com credenciais n\xE3o comprova leitura no navegador.\r\n- Testes locais verificam agrupamento SameSite e preserva\xE7\xE3o dos IDs do History. A revis\xE3o visual foi feita no harness; instala\xE7\xE3o deste ZIP no Caido permanece pendente.\r\n\r\n\r\n## 2.0.9 \u2014 em teste\r\n\r\n- Analisa cada request passiva em scope para aplicar destaque cinza ou pela maior severidade confirmada no HTTP History; registra todas as ocorr\xEAncias de achados repetidos.\r\n- Agrupa os achados do plugin por host e assinatura. A descri\xE7\xE3o lista as requests afetadas e oferece investiga\xE7\xE3o ativa por achado ou por host; o Dashboard conta informativos.\r\n- Adiciona Setup para dom\xEDnio DNS OOB, URL de consulta e chave opcional no SQLite local do plugin. Log4Shell e as provas JSF usam essa configura\xE7\xE3o; um erro ou demora HTTP n\xE3o confirma Log4Shell.\r\n- Separa JSF em triagem GET informativa, prova DNS URLDNS e prova RCE CC6 opcional ap\xF3s DNS confirmado. O comando de prova \xE9 fixo (`whoami`), e a confirma\xE7\xE3o requer callbacks vinculados ao nonce.\r\n- Renderiza o README na aba Sobre sem exibir tags HTML literais do cabe\xE7alho.\r\n- Testes sint\xE9ticos cobrem ocorr\xEAncias e cores, enumera\xE7\xE3o de host, configura\xE7\xE3o OOB, streams Java compactados e correla\xE7\xE3o de callbacks. A integra\xE7\xE3o dos novos checks com uma inst\xE2ncia Caido e um servi\xE7o OOB real ainda est\xE1 pendente.\r\n\r\n## 2.0.8 \u2014 em teste\r\n\r\n- A prova JSP de Spring4Shell preserva GET em endpoints que s\xF3 aceitam GET. O fluxo aguarda a rota\xE7\xE3o do access log do Tomcat antes de gravar o marcador e espera a disponibiliza\xE7\xE3o do JSP antes de concluir que a prova falhou.\r\n- A PoC passou em um laborat\xF3rio local descart\xE1vel com Spring WebMVC 5.3.17, Tomcat 8.5.77 e JDK 11. O JSP retornou o marcador exclusivo e apagou seu arquivo. Outros ambientes n\xE3o foram validados.\r\n\r\n## 2.0.7 \u2014 em teste\r\n\r\n- O PR #3 foi integrado seletivamente: `java4shell-detection` e `nginx2root-detection` foram adaptados como triagem passiva informativa. Nenhum payload de corrup\xE7\xE3o de mem\xF3ria \xE9 enviado. A troca integral do motor, os checks ativos OOB sem depend\xEAncias presentes e o reconhecimento de comandos ficaram fora desta vers\xE3o; veja `docs/PR3-REVIEW.md`.\r\n- Java4Shell (CVE-2026-114938) e Spring4Shell (CVE-2022-22965) s\xE3o problemas distintos. A grava\xE7\xE3o de JSP valida somente Spring4Shell.\r\n- `spring4shell-passive` identifica par\xE2metros de data binding de CVE-2022-22965 em query e formul\xE1rios sem enviar requests. O resultado \xE9 sempre possibilidade informativa, mesmo quando observa a cadeia do AccessLogValve.\r\n- `spring4shell-jsp-proof` \xE9 um check ativo separado: exige escolha manual do check e opt-in adicional de grava\xE7\xE3o de JSP em cada execu\xE7\xE3o. Usa marcador fixo sem comandos, tenta restaurar configura\xE7\xF5es comuns do log e s\xF3 confirma quando o JSP retorna o marcador exclusivo. Pode alterar configura\xE7\xE3o customizada ou deixar arquivo no alvo; usar somente com autoriza\xE7\xE3o e plano de limpeza.\r\n- O di\xE1logo de scan n\xE3o inclui a PoC no bot\xE3o **Marcar vis\xEDveis**. Testes sint\xE9ticos cobrem detec\xE7\xE3o, bloqueio do opt-in e correla\xE7\xE3o do marcador; a PoC ainda n\xE3o foi executada contra uma aplica\xE7\xE3o Spring vulner\xE1vel real.\r\n\r\n## 2.0.6 \u2014 em teste\r\n\r\n- A aba Findings do plugin agrupa possibilidades informativas e vulnerabilidades confirmadas por host em se\xE7\xF5es expans\xEDveis com contagem, preservando sele\xE7\xE3o, detalhes e confirma\xE7\xE3o manual.\r\n- O indicador de vers\xE3o exibido no painel foi atualizado.\r\n\r\n## 2.0.5 \u2014 em teste\r\n\r\n- Findings nativos confirmados usam um reporter por host exato da request, normalizado para min\xFAsculas e sem ponto final. Confirma\xE7\xF5es manuais e provas autom\xE1ticas compartilham o mesmo agrupamento; subdom\xEDnios permanecem separados.\r\n- Findings gravados antes desta vers\xE3o mant\xEAm o reporter original; o SDK de backend do Caido n\xE3o oferece atualiza\xE7\xE3o desses registros.\r\n\r\n## 2.0.4 \u2014 em teste\r\n\r\n- O passivo destaca no HTTP History a request original que produziu um achado: cinza para possibilidade informativa; azul, amarelo, vermelho e roxo para vulnerabilidades confirmadas de criticidade baixa, m\xE9dia, alta e cr\xEDtica.\r\n- A confirma\xE7\xE3o manual de um achado passivo eleva o destaque da request. Achados concorrentes n\xE3o reduzem uma cor de maior criticidade.\r\n- Sem sele\xE7\xE3o expl\xEDcita de scope no plugin, o passivo considera os presets definidos no projeto. Sem preset, n\xE3o analisa requests.\r\n- Prova local no Caido 0.59.1: resposta interceptada gerou tr\xEAs achados informativos e linha cinza; confirma\xE7\xE3o manual de baixa criticidade mudou a mesma linha para azul e criou um Finding nativo. A prova usou o backend derivado carregado no laborat\xF3rio, n\xE3o uma instala\xE7\xE3o do ZIP 2.0.4.\r\n\r\n## 2.0.3 \u2014 em teste\r\n\r\n- Dashboard mostra apenas sess\xF5es ativas em andamento e um gr\xE1fico de vulnerabilidades confirmadas por severidade.\r\n- Findings separa possibilidades informativas de vulnerabilidades confirmadas. Confirma\xE7\xE3o manual exige criticidade e descri\xE7\xE3o da reprodu\xE7\xE3o; somente confirmadas s\xE3o publicadas nos Findings nativos do Caido.\r\n- Logs registra chamadas dos checks ativos e passivos, com pagina\xE7\xE3o e ID da request; o envio solicita persist\xEAncia no banco do Caido.\r\n- Teste isolado no Caido 0.59.1: a request gerada pelo check apareceu em **Search** ao habilitar a origem **Plugin**, mas n\xE3o em **HTTP History**. A interface de Logs agora indica esse caminho.\r\n- Checks podem marcar uma prova autom\xE1tica com `validationStatus: "confirmed"`; o bundle recebido n\xE3o possui tal marca\xE7\xE3o, portanto seus achados come\xE7am informativos at\xE9 valida\xE7\xE3o manual.\r\n\r\n## 2.0.2 \u2014 pr\xE9-release\r\n\r\n- Exige sele\xE7\xE3o expl\xEDcita de checks antes de cada scan ativo; sele\xE7\xE3o vazia n\xE3o inicia tr\xE1fego.\r\n- Separa crawling e descoberta por wordlist em op\xE7\xF5es independentes, desligadas ao abrir o di\xE1logo.\r\n- Move o opt-in de probes SQLi em login POST para cada execu\xE7\xE3o.\r\n- Isola findings por troca de projeto, cancela checks passivos em andamento e ignora resultados tardios de scans do projeto anterior.\r\n- Adiciona build reproduz\xEDvel do frontend a partir do bundle recebido, com Anime.js e testes sint\xE9ticos sem tr\xE1fego de scanner.\r\n\r\n## 2.0.1 \u2014 pacote recebido\r\n\r\n- Findings de dados sens\xEDveis exibem matches completos.\r\n- Detec\xE7\xE3o passiva de marcadores de streams Java em bytes, Base64, hexadecimal e par\xE2metros URL encoded.\r\n- Manifesto, backend e frontend compilados distribu\xEDdos no ZIP.\r\n\r\nAs entradas de 2.0.1 descrevem o pacote recebido e seu README original. N\xE3o h\xE1 fontes, testes ou tags anteriores neste arquivo para validar todo o hist\xF3rico de vers\xF5es citado no material original. As vers\xF5es 2.0.2 a 2.0.9 s\xE3o derivadas do bundle recebido. A valida\xE7\xE3o instalada de 2.0.3 foi limitada a um projeto tempor\xE1rio local, um check ativo e uma request gerada pelo plugin; n\xE3o valida os demais checks nem o comportamento em alvos reais.\r\n';
var ee = "#e6e9ef";
var oe = "#aab4c3";
var U = "#30394a";
var be = "#171c26";
var pe = "#fb923c";
function T(s, p) {
  const u = document.createElement(s);
  return u.style.cssText = p, u;
}
function G(s, p) {
  const u = /(\*\*([^*]+)\*\*|`([^`]+)`|!?\[([^\]]+)\]\(([^)]+)\))/g;
  let l = 0;
  for (const r of p.matchAll(u)) {
    const y = r.index ?? 0;
    if (s.append(document.createTextNode(p.slice(l, y))), r[2]) {
      const I = T("strong", `color:${ee};font-weight:700`);
      I.textContent = r[2], s.append(I);
    } else if (r[3]) {
      const I = T("code", `color:${pe};background:#242b38;padding:1px 5px;border-radius:4px`);
      I.textContent = r[3], s.append(I);
    } else if (r[4] && r[5]) {
      const I = r[5];
      if (r[0].startsWith("!") && /^https:\/\/img\.shields\.io\/[^\s]+$/i.test(I)) {
        const P = T("img", "max-height:23px;max-width:100%;vertical-align:middle;margin-right:5px");
        P.src = I, P.alt = r[4], s.append(P);
      } else if (/^https:\/\/[^\s]+$/i.test(I)) {
        const P = T("a", "color:#93c5fd;text-decoration:none");
        P.href = I, P.target = "_blank", P.rel = "noopener noreferrer", P.textContent = r[4], s.append(P);
      } else
        s.append(document.createTextNode(r[4]));
    }
    l = y + r[0].length;
  }
  s.append(document.createTextNode(p.slice(l)));
}
function ve(s) {
  const p = T("article", `color:${oe};font-size:12.5px;line-height:1.65;overflow-wrap:anywhere`), u = s.replace(/\r\n/g, `
`).split(`
`);
  for (let l = 0; l < u.length; l++) {
    const r = u[l].trim();
    if (!r) continue;
    if (/^<\/?div\b[^>]*>$|^<img\b[^>]*>$/i.test(r)) continue;
    if (r.startsWith("```")) {
      const $ = T("pre", `white-space:pre-wrap;overflow-wrap:anywhere;background:#10151f;border:1px solid ${U};border-radius:9px;padding:12px;color:#cbd5e1;font-size:11.5px`), b = [];
      for (; ++l < u.length && !u[l].trim().startsWith("```"); ) b.push(u[l]);
      $.textContent = b.join(`
`), p.append($);
      continue;
    }
    if (r === "---") {
      p.append(T("hr", `border:0;border-top:1px solid ${U};margin:20px 0`));
      continue;
    }
    const y = /^(#{1,3})\s+(.+)$/.exec(r);
    if (y) {
      const $ = y[1].length, b = T(
        $ === 1 ? "h2" : $ === 2 ? "h3" : "h4",
        `color:${ee};font-size:${$ === 1 ? 22 : $ === 2 ? 16 : 13}px;margin:${$ === 1 ? 0 : 20}px 0 10px;line-height:1.3`
      );
      G(b, y[2]), p.append(b);
      continue;
    }
    if (r.startsWith("|")) {
      const $ = [];
      for (; l < u.length && u[l].trim().startsWith("|"); ) {
        const E = u[l].trim().slice(1, -1).split("|").map((L) => L.trim());
        E.every((L) => /^:?-{3,}:?$/.test(L)) || $.push(E), l++;
      }
      l--;
      const b = T("div", "overflow-x:auto;margin:14px 0"), q = T("table", `border-collapse:collapse;width:100%;min-width:500px;color:${oe}`);
      $.forEach((E, L) => {
        const z = document.createElement("tr");
        E.forEach((J) => {
          const H = T(L === 0 ? "th" : "td", `border-bottom:1px solid ${U};padding:9px;text-align:left;vertical-align:top;${L === 0 ? `color:${ee};background:#202838` : ""}`);
          G(H, J), z.append(H);
        }), q.append(z);
      }), b.append(q), p.append(b);
      continue;
    }
    const I = /^([-*]|\d+\.)\s+(.+)$/.exec(r);
    if (I) {
      const $ = /^\d/.test(I[1]), b = T($ ? "ol" : "ul", "margin:9px 0 14px;padding-left:22px");
      for (; l < u.length; ) {
        const q = /^([-*]|\d+\.)\s+(.+)$/.exec(u[l].trim());
        if (!q || /^\d/.test(q[1]) !== $) break;
        const E = T("li", "margin:4px 0");
        G(E, q[2]), b.append(E), l++;
      }
      l--, p.append(b);
      continue;
    }
    const P = r.startsWith(">"), A = T(P ? "blockquote" : "p", P ? `margin:14px 0;padding:10px 14px;background:#202838;border-left:3px solid ${pe};border-radius:6px` : "margin:0 0 12px");
    G(A, P ? r.slice(1).trim() : r), p.append(A);
  }
  return p;
}
function ye() {
  const s = T("section", `background:${be};border:1px solid ${U};border-radius:12px;padding:18px 20px;max-height:min(62vh,700px);overflow-y:auto`), p = T("div", "display:flex;gap:8px;margin-bottom:18px"), u = document.createElement("div"), l = (r) => {
    u.replaceChildren(ve(r === "README" ? xe : he));
    for (const y of Array.from(p.querySelectorAll("button")))
      y.style.background = y.textContent === r ? "#f97316" : "#202838", y.style.color = y.textContent === r ? "#111721" : oe;
  };
  for (const r of ["README", "Changelog"]) {
    const y = T("button", `border:1px solid ${U};border-radius:8px;padding:7px 14px;cursor:pointer;font-size:12px;font-weight:700`);
    y.type = "button", y.textContent = r, y.addEventListener("click", () => l(r)), p.append(y);
  }
  return s.append(p, u), l("README"), s;
}
var de = "/offensia-scanner";
var Z = "offensia-scanner.scan-request";
var e = {
  text: "#e6e9ef",
  muted: "#9aa4b2",
  faint: "#6b7483",
  bg: "#12161f",
  card: "#171c26",
  cardAlt: "#1c222e",
  border: "#2a3140",
  accent: "#f97316",
  accentSoft: "rgba(249,115,22,0.16)",
  green: "#22c55e",
  greenText: "#4ade80",
  blue: "#3b82f6",
  blueText: "#60a5fa"
};
var k = {
  critical: "#a78bfa",
  high: "#f87171",
  medium: "#fbbf24",
  low: "#60a5fa",
  info: "#94a3b8"
};
var W = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4
};
function o(s, p = {}, u = []) {
  const l = document.createElement(s);
  for (const [r, y] of Object.entries(p))
    r === "style" ? l.setAttribute("style", y) : r === "className" ? l.className = y : l[r] = y;
  for (const r of u)
    l.append(typeof r == "string" ? document.createTextNode(r) : r);
  return l;
}
function ce(s) {
  const p = k[s] ?? k.info;
  const label = { critical: "Cr\xEDtica", high: "Alta", medium: "M\xE9dia", low: "Baixa", info: "Informativo" }[s] ?? s;
  return o(
    "span",
    {
      style: `display:inline-block;padding:2px 9px;border-radius:999px;color:#0b0f17;font-size:10.5px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;background:${p};`
    },
    [label]
  );
}
function ke(s) {
  const p = o("div", {
    style: `height:100%;max-height:100%;min-height:0;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;padding:24px clamp(16px,3vw,36px) 28px;font-family:system-ui,-apple-system,sans-serif;color:${e.text};width:100%;`
  });
  p.append(o("style", {}, [`
    .offensia-findings-host { container: offensia-findings / inline-size; }
    .offensia-findings-layout { display:grid;grid-template-columns:minmax(280px,min(38%,420px)) minmax(0,1fr);gap:14px;align-items:start; }
    @container offensia-findings (max-width: 800px) { .offensia-findings-layout { grid-template-columns:minmax(0,1fr); } }
    .offensia-severity-choice:has(input:checked) { border-color:#fb923c !important;background:rgba(249,115,22,.13) !important; }
    .offensia-severity-choice:focus-within { outline:2px solid #fdba74;outline-offset:2px; }
  `]));
  const u = o("header", {
    style: "position:relative;overflow:hidden;border:1px solid #465166;border-radius:18px;padding:clamp(22px,4vw,38px);margin-bottom:18px;background:radial-gradient(circle at 88% 12%,rgba(249,115,22,.21),transparent 28%),linear-gradient(rgba(96,165,250,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(96,165,250,.055) 1px,transparent 1px),linear-gradient(125deg,#1c2637 0%,#161e2b 55%,#111720 100%);background-size:auto,26px 26px,26px 26px,auto;box-shadow:0 16px 42px rgba(0,0,0,.20);"
  }), l = o("div", {
    style: "position:absolute;right:-130px;top:-160px;width:390px;height:390px;border:1px solid rgba(249,115,22,.2);border-radius:50%;box-shadow:0 0 0 46px rgba(249,115,22,.035),0 0 0 92px rgba(249,115,22,.025);pointer-events:none;"
  }), r = o("span", {
    style: "display:inline-grid;place-items:center;width:42px;height:42px;border-radius:12px;background:linear-gradient(145deg,#fb923c,#ea580c);color:#111721;font-size:23px;font-weight:900;box-shadow:0 8px 22px rgba(249,115,22,.25);"
  }, ["O"]), y = o("div", {
    style: "display:flex;align-items:center;gap:12px;margin-bottom:17px;position:relative;"
  }, [
    r,
    o("span", { style: `font-size:11px;font-weight:800;letter-spacing:.16em;color:${e.accent};` }, ["OFFENSIA / SECURITY TOOLING"]),
    o("span", { style: `font-size:10px;color:${e.muted};border:1px solid #596273;border-radius:999px;padding:3px 9px;margin-left:auto;white-space:nowrap;` }, ["v2.0.12"])
  ]), I = o("div", { style: "min-width:0;flex:1 1 420px;" }, [
    o("div", { style: "display:inline-flex;align-items:center;gap:7px;margin-bottom:13px;color:#93c5fd;font:700 10px ui-monospace,monospace;letter-spacing:.13em;" }, [
      o("span", { style: `width:6px;height:6px;border-radius:50%;background:${e.green};box-shadow:0 0 9px ${e.green};` }),
      "WEB / API ATTACK SURFACE"
    ]),
    o("h1", { style: "position:relative;margin:0 0 8px;font-size:clamp(26px,3vw,38px);line-height:1.12;letter-spacing:-.04em;font-weight:800;color:#f4f6fa;" }, ["OffensIA Scanner"]),
    o("p", { style: "position:relative;max-width:570px;margin:0 0 18px;color:#b6c0ce;font-size:13px;line-height:1.6;" }, [
      "Mapeie a superf\xEDcie web. Valide hip\xF3teses com checks ativos e acompanhe evid\xEAncias no tr\xE1fego."
    ]),
    o("div", { style: "position:relative;display:flex;flex-wrap:wrap;gap:8px;" }, [
      o("span", { style: "padding:6px 10px;border:1px solid rgba(96,165,250,.27);border-radius:7px;background:rgba(59,130,246,.10);color:#93c5fd;font-size:11px;font-weight:700;" }, ["PASSIVE MONITORING"]),
      o("span", { style: "padding:6px 10px;border:1px solid rgba(249,115,22,.28);border-radius:7px;background:rgba(249,115,22,.10);color:#fdba74;font-size:11px;font-weight:700;" }, ["ACTIVE VALIDATION"])
    ])
  ]), P = o("div", {
    style: "flex:0 1 310px;min-width:min(100%,260px);border:1px solid #435067;border-radius:12px;overflow:hidden;background:rgba(10,16,27,.82);box-shadow:0 18px 32px rgba(0,0,0,.24),inset 0 0 28px rgba(59,130,246,.035);font-family:ui-monospace,SFMono-Regular,monospace;"
  });
  P.append(o("div", {
    style: `display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid ${e.border};background:rgba(255,255,255,.035);`
  }, [
    ...["#ef4444", "#fbbf24", "#22c55e"].map((t) => o("span", { style: `width:7px;height:7px;border-radius:50%;background:${t};` })),
    o("span", { style: `margin-left:auto;color:${e.faint};font-size:9px;letter-spacing:.1em;` }, ["EXEMPLO \xB7 HTTP FLOW"])
  ])), P.append(o("div", { style: "padding:14px 15px 15px;display:grid;gap:5px;font-size:11px;line-height:1.5;" }, [
    o("div", { style: "color:#fb923c;" }, ["> GET / HTTP/1.1"]),
    o("div", { style: "color:#93c5fd;" }, ["  Host: alvo-em-escopo"]),
    o("div", { style: `color:${e.faint};` }, ["  Accept: text/html, application/json"]),
    o("div", { style: `height:1px;background:${e.border};margin:5px 0;` }),
    o("div", { style: `color:${e.greenText};` }, ["< HTTP/1.1 200 OK"]),
    o("div", { style: `color:${e.muted};` }, ["  analyse \u2192 validate \u2192 evidence"])
  ])), u.append(l, y, o("div", {
    style: "position:relative;display:flex;align-items:center;gap:clamp(18px,4vw,42px);flex-wrap:wrap;"
  }, [I, P])), p.append(u);
  const intro = o("p", { style: `margin:0 0 14px;color:${e.muted};font-size:12px;` }, [
    "Checks passivos analisam o tr\xE1fego em escopo. Para iniciar checks ativos, clique com o bot\xE3o direito em uma request e escolha 'Scan with OffensIA'."
  ]);
  p.append(intro);
  const A = o("div", {
    style: `display:flex;align-items:center;gap:10px;padding:11px 14px;border-radius:10px;margin-bottom:14px;background:${e.card};border:1px solid ${e.border};border-left:3px solid ${e.faint};`
  }), $ = o("span", {
    style: `width:10px;height:10px;border-radius:50%;background:${e.faint};display:inline-block;flex:none;`
  }), b = o("span", { style: `font-weight:700;font-size:13px;color:${e.muted};` }, ["Idle"]), q = o("span", { style: `color:${e.faint};margin-left:auto;font-size:11.5px;` }, [""]);
  A.append($, b, q), p.append(A);
  const E = ["Dashboard", "Findings", "Checks", "Scan", "Logs", "Setup", "Sobre"];
  let L = "Dashboard";
  const z = {
    Dashboard: o("div"),
    Findings: o("div"),
    Checks: o("div"),
    Scan: o("div"),
    Logs: o("div"),
    Setup: o("div"),
    Sobre: ye()
  };
  z.Findings.className = "offensia-findings-host";
  renderOobSetup(s, z.Setup);
  z.Checks.style.maxHeight = "min(62vh, 620px)", z.Checks.style.overflowY = "auto", z.Checks.style.paddingRight = "6px";
  const J = {}, H = (t) => `padding:7px 16px;border:none;cursor:pointer;font-size:12.5px;font-weight:600;border-radius:8px;background:${t ? e.accent : "transparent"};color:${t ? "#0b0f17" : e.muted};transition:all .15s;`, ae = o("div", {
    style: `display:flex;flex-wrap:wrap;gap:4px;margin-bottom:16px;background:${e.cardAlt};padding:4px;border-radius:10px;width:fit-content;max-width:100%;box-sizing:border-box;border:1px solid ${e.border};`
  }), te = (t) => {
    L = t;
    u.style.display = t === "Dashboard" ? "" : "none";
    intro.style.display = t === "Dashboard" ? "" : "none";
    for (const m of E)
      z[m].style.display = m === t ? "block" : "none", J[m].style.cssText = H(m === t);
    O();
  };
  for (const t of E) {
    const m = o("button", { style: H(t === L) }, [t]);
    m.addEventListener("click", () => te(t)), J[t] = m, ae.append(m);
  }
  p.append(ae);
  const ne = o("div");
  for (const t of E) ne.append(z[t]);
  p.append(ne);
  let chartSignature = "";
  let chartAnimations = [];
  let findingGroupAnimations = [];
  const chartMotionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  chartMotionPreference.addEventListener("change", () => {
    if (!chartMotionPreference.matches) return;
    for (const { animation, bar, width } of chartAnimations) {
      animation.cancel();
      bar.style.width = width;
    }
    chartAnimations = [];
    for (const animation of findingGroupAnimations) animation.cancel();
    findingGroupAnimations = [];
  });
  const le = (t, m) => {
    const h = t.filter((f) => f.status === "running"), w = t.filter((f) => f.status === "paused"), a = t.filter((f) => f.status === "stopping"), v = (/* @__PURE__ */ new Date()).toLocaleTimeString(), c = (f, S) => {
      $.style.cssText = `width:10px;height:10px;border-radius:50%;background:${f};display:inline-block;flex:none;`;
    };
    if (h.length > 0) {
      c(e.green, true);
      const f = h.reduce((d, i) => d + i.checksTotal, 0), S = h.reduce((d, i) => d + i.checksCompleted, 0);
      b.textContent = `SCAN EXECUTANDO \u2014 ${h.length} sess\xE3o(\xF5es) ativa(s)`, b.style.color = e.greenText, A.style.borderLeftColor = e.green, A.style.background = "rgba(34,197,94,0.10)", q.textContent = `${S}/${f} checks \xB7 ${v}`;
    } else if (a.length > 0)
      c(e.accent, true), b.textContent = `PARANDO \u2014 ${a.length} sess\xE3o(\xF5es); aguardando request em curso`, b.style.color = e.accent, A.style.borderLeftColor = e.accent, A.style.background = e.card, q.textContent = v;
    else if (w.length > 0)
      c(e.accent, false), b.textContent = `SCAN PAUSADO \u2014 ${w.length} sess\xE3o(\xF5es)`, b.style.color = e.accent, A.style.borderLeftColor = e.accent, A.style.background = e.card, q.textContent = v;
    else {
      c(e.faint, false);
      b.textContent = "Nenhum scan ativo em andamento", b.style.color = e.muted, A.style.borderLeftColor = e.faint, A.style.background = e.card, q.textContent = v;
    }
  }, M = (t) => o("h2", { style: `font-size:13px;font-weight:700;margin:0 0 10px;color:${e.text};text-transform:uppercase;letter-spacing:.04em;` }, [t]), N = (t) => o("div", { style: `color:${e.faint};font-size:13px;padding:18px;text-align:center;border:1px dashed ${e.border};border-radius:10px;` }, [t]), ue = (t, findings) => {
    const h = z.Dashboard;
    for (const { animation } of chartAnimations) animation.cancel();
    chartAnimations = [];
    const active = t.filter((session) => ["running", "paused", "stopping"].includes(session.status));
    h.replaceChildren(), h.append(M("Scans ativos em andamento")), active.length === 0 && h.append(N("Nenhum scan ativo em andamento."));
    for (const a of [...active].reverse()) {
      const n = a.checksTotal > 0 ? Math.round(a.checksCompleted / a.checksTotal * 100) : 0, v = a.status === "running" ? e.greenText : a.status === "paused" || a.status === "stopping" ? e.accent : a.status === "completed" ? e.green : a.status === "failed" ? k.high : e.muted, c = o("div", {
        style: `background:${e.card};border:1px solid ${e.border};border-radius:12px;padding:14px 16px;margin-bottom:12px;`
      });
      c.append(
        o("div", { style: "display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;" }, [
          o("strong", { style: `font-size:13px;color:${e.text};font-family:ui-monospace,monospace;` }, [a.id]),
          o("span", { style: `font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:${v};` }, [a.status])
        ]),
        o("div", { style: `font-size:12px;color:${e.muted};margin-bottom:9px;` }, [
          `${a.requestIDs.length + (a.discoveredTargets ?? 0)} alvo(s) \xB7 ${a.checksCompleted}/${a.checksTotal} checks \xB7 ${a.findings.length} achado(s) \xB7 perfil ${a.config.profile ?? "padr\xE3o"}`
        ]),
        o("div", { style: `font-size:11.5px;color:${e.muted};margin-bottom:9px;` }, [
          `${a.requestsTotal} requests \xB7 ${a.progress.filter((d) => d.status === "running").length} / ${a.config.concurrentChecks} threads ativas`
        ]),
        o("div", { style: `height:8px;background:${e.cardAlt};border-radius:999px;overflow:hidden;position:relative;` }, [
          o("div", { style: `height:100%;width:${n}%;background:linear-gradient(90deg,${e.accent},#fb923c);border-radius:999px;` })
        ])
      ), a.interruptReason === "RequestLimit" && c.append(o("div", { style: `margin-top:10px;color:${e.accent};font-size:12px;` }, ["Scan encerrado no limite de requests configurado."])), a.error && a.interruptReason !== "RequestLimit" && c.append(o("div", {
        style: `margin-top:10px;padding:10px 12px;border-radius:8px;background:rgba(248,113,113,.10);border:1px solid rgba(248,113,113,.35);color:${k.high};font-size:12px;overflow-wrap:anywhere;`
      }, [`Falha do scan: ${a.error}`]));
      const f = a.progress.filter((d) => d.status === "failed" && d.errorMessage);
      for (const d of f.slice(-3)) c.append(o("div", {
        style: `margin-top:6px;color:${k.high};font-size:11px;overflow-wrap:anywhere;`
      }, [`${d.checkID}: ${d.errorMessage}`]));
      const S = a.progress.filter((d) => d.status === "running");
      if (S.length > 0)
        for (const d of S.slice(0, 3)) {
          const i = j.find((C) => C.id === d.checkID), x = o("div", { style: `margin-top:11px;padding:10px 12px;border-radius:8px;background:${e.cardAlt};border:1px solid ${e.border};` });
          x.append(
            o("div", { style: `color:${e.greenText};font-size:12px;font-weight:700;` }, [(i == null ? void 0 : i.name) ?? d.checkID]),
            o("div", { style: `color:${e.muted};font-size:11.5px;line-height:1.5;margin-top:3px;` }, [(i == null ? void 0 : i.description) ?? "Executando valida\xE7\xE3o no alvo selecionado."]),
            o("div", { style: `color:${e.faint};font-size:10.5px;margin-top:5px;font-family:ui-monospace,monospace;` }, [
              `Etapa: ${d.stepName ?? "iniciando"} \xB7 requests enviadas: ${d.requestsSent ?? 0}`
            ])
          ), c.append(x);
        }
      {
        const d = o("div", { style: "display:flex;gap:8px;margin-top:12px;" }), i = (x, C, B) => {
          const R = o("button", { type: "button", style: `padding:6px 12px;border:1px solid ${C};border-radius:7px;background:transparent;color:${C};cursor:pointer;font-size:11px;font-weight:700;` }, [x]);
          return R.addEventListener("click", B), R;
        };
        a.status === "running" && d.append(i("Pause", e.accent, () => {
          s.backend.pauseScanSession(a.id), O();
        })), a.status === "paused" && d.append(i("Resume", e.greenText, () => {
          s.backend.resumeScanSession(a.id), O();
        })), (a.status === "running" || a.status === "paused") && d.append(i("Stop", k.high, () => {
          s.backend.cancelScanSession(a.id).then(() => O());
        })), d.append(i("Apagar", e.muted, () => {
          s.backend.deleteScanSession(a.id).then(() => O());
        })), c.append(d);
      }
      h.append(c);
    }
    const confirmed = findings.filter((finding) => finding.validationStatus === "confirmed" && finding.severity !== "info");
    const potential = findings.filter((finding) => finding.validationStatus === "suspected");
    const informational = findings.filter((finding) => finding.validationStatus !== "confirmed" && finding.validationStatus !== "suspected");
    const summary = o("div", { style: "display:flex;flex-wrap:wrap;gap:12px;margin:18px 0 4px;" });
    for (const [label, count] of [["Possibilidades", potential.length], ["Informativos", informational.length]]) summary.append(o("div", { style: `flex:1 1 180px;padding:13px 16px;background:${e.card};border:1px solid ${e.border};border-radius:12px;color:${e.text};font-size:12px;` }, [o("strong", { style: "font-size:18px;display:block;" }, [String(count)]), label]));
    h.append(summary);
    const levels = ["critical", "high", "medium", "low"];
    const counts = Object.fromEntries(levels.map((severity) => [severity, confirmed.filter((finding) => finding.severity === severity).length]));
    const max = Math.max(1, ...Object.values(counts));
    const chart = o("div", { style: `background:${e.card};border:1px solid ${e.border};border-radius:12px;padding:16px;` });
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", `Vulnerabilidades confirmadas por severidade: cr\xEDtica ${counts.critical}, alta ${counts.high}, m\xE9dia ${counts.medium}, baixa ${counts.low}`);
    const bars = [];
    for (const severity of levels) {
      const width = `${counts[severity] / max * 100}%`;
      const bar = o("div", { style: `height:100%;width:${width};background:${k[severity]};` });
      bars.push({ bar, width });
      chart.append(o("div", { style: "display:grid;grid-template-columns:72px minmax(0,1fr) 34px;align-items:center;gap:10px;margin:9px 0;font-size:12px;" }, [
        o("span", { style: `color:${k[severity]};font-weight:700;text-transform:capitalize;` }, [severity === "critical" ? "Cr\xEDtica" : severity === "high" ? "Alta" : severity === "medium" ? "M\xE9dia" : "Baixa"]),
        o("div", { style: `height:16px;background:${e.cardAlt};border-radius:5px;overflow:hidden;` }, [bar]),
        o("strong", { style: `text-align:right;color:${e.text};` }, [String(counts[severity])])
      ]));
    }
    h.append(o("div", { style: "height:18px;" }), M(`Vulnerabilidades confirmadas (${confirmed.length})`), chart);
    const currentSignature = JSON.stringify(counts);
    if (currentSignature !== chartSignature && !chartMotionPreference.matches) {
      for (const { bar, width } of bars) if (width !== "0%") chartAnimations.push({ bar, width, animation: animate(bar, { width: ["0%", width], duration: 320, ease: "out(3)" }) });
    }
    chartSignature = currentSignature;
  };
  let Q;
  let findingView = "potential";
  const openFindingHosts = /* @__PURE__ */ new Map();
  const findingHost = (finding) => String(finding.host ?? "").trim().toLowerCase().replace(/\.$/, "") || "Host desconhecido";
  const validationLabel = (status) => status === "confirmed" ? "confirmada" : status === "suspected" ? "possibilidade" : "informativo";
  const se = (t) => {
    const m = z.Findings;
    const focusedHost = m.contains(document.activeElement) && document.activeElement?.tagName === "SUMMARY" ? document.activeElement.parentElement?.dataset.host : void 0;
    for (const animation of findingGroupAnimations) animation.cancel();
    findingGroupAnimations = [];
    m.replaceChildren();
    const confirmed = t.filter((finding) => finding.validationStatus === "confirmed" && finding.severity !== "info");
    const potential = t.filter((finding) => finding.validationStatus === "suspected");
    const informational = t.filter((finding) => finding.validationStatus !== "confirmed" && finding.validationStatus !== "suspected");
    const shown = findingView === "confirmed" ? confirmed : findingView === "informational" ? informational : potential;
    const w = o("div", { style: "display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:12px;flex-wrap:wrap;" });
    w.append(M("Achados do Scanner"));
    const a = o("button", {
      style: `padding:5px 12px;font-size:11.5px;font-weight:600;border:1px solid ${e.border};border-radius:8px;cursor:pointer;background:${e.cardAlt};color:${e.muted};`
    }, ["Limpar painel"]);
    if (a.addEventListener("click", () => void s.backend.clearFindings().then(() => O())), w.append(a), m.append(w), t.length === 0) {
      m.append(N("Nenhum achado registrado ainda."));
      return;
    }
    const tabs = o("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;" });
    for (const [id, label, count] of [["potential", "Possibilidades", potential.length], ["informational", "Informativos", informational.length], ["confirmed", "Vulnerabilidades confirmadas", confirmed.length]]) {
      const button = o("button", { type: "button", style: `padding:8px 12px;border-radius:8px;border:1px solid ${findingView === id ? e.accent : e.border};background:${findingView === id ? e.cardAlt : e.card};color:${e.text};cursor:pointer;font-size:12px;font-weight:700;` }, [`${label} (${count})`]);
      button.setAttribute("aria-pressed", String(findingView === id));
      button.addEventListener("click", () => {
        findingView = id;
        Q = void 0;
        se(t);
      });
      tabs.append(button);
    }
    m.append(tabs);
    if (shown.length === 0) {
      m.append(N(findingView === "confirmed" ? "Nenhuma vulnerabilidade confirmada." : findingView === "informational" ? "Nenhum informativo." : "Nenhuma possibilidade."));
      return;
    }
    const grouped = /* @__PURE__ */ new Map();
    for (const finding of [...shown].sort((i, x) => (W[i.severity] ?? 9) - (W[x.severity] ?? 9) || x.detectedAt - i.detectedAt)) {
      const key2 = `${findingHost(finding)}\0${finding.checkID}\0${finding.name}\0${finding.validationStatus}\0${finding.severity}`;
      if (!grouped.has(key2)) grouped.set(key2, { ...finding, groupMembers: [], occurrences: [], affectedCookies: [] });
      const group = grouped.get(key2);
      group.groupMembers.push(finding);
      group.occurrences.push(...finding.occurrences ?? [{ requestID: finding.historyRequestID ?? finding.requestID, path: finding.path, detectedAt: finding.detectedAt }]);
      group.affectedCookies.push(...finding.affectedCookies ?? []);
    }
    const v = [...grouped.values()].map((group) => {
      group.occurrences = [...new Map(group.occurrences.filter((item) => item.requestID != null).map((item) => [`${item.requestID}:${item.path ?? ""}`, item])).values()];
      group.affectedCookies = [...new Map(group.affectedCookies.map((item) => [`${item.name}:${item.issue}:${item.requestID}`, item])).values()];
      return group;
    }), c = o("div", { className: "offensia-findings-layout" }), f = o("div", { style: "min-width:0;" }), S = o("aside", {
      style: `box-sizing:border-box;background:${e.card};border:1px solid ${e.border};border-radius:12px;padding:16px;min-height:130px;min-width:0;overflow-wrap:anywhere;`
    }), d = v.find((i) => i.id === Q);
    d ? S.append(
      o("h3", { style: "margin:0 0 10px;font-size:15px;" }, [d.name]),
      ce(d.severity),
      o("span", { style: `display:inline-block;margin-left:8px;color:${e.muted};font-size:11px;` }, [`Valida\xE7\xE3o: ${validationLabel(d.validationStatus)}`]),
      o("p", { style: `color:${e.muted};font-size:12px;` }, [
        `${d.checkID} \xB7 ${d.host ?? ""}${d.path ?? ""}`
      ]),
      o("div", { style: `font-size:12.5px;line-height:1.55;color:${e.text};` }, [ve(d.description || "Sem detalhes fornecidos pelo check.")])
    ) : S.append(N("Selecione um achado para ver o que foi detectado e por qu\xEA."));
    if (d) {
      if (d.affectedCookies.length) {
        const cookies = o("div", { style: `margin-top:15px;padding-top:12px;border-top:1px solid ${e.border};font-size:12px;` }, [o("strong", {}, [`Cookies afetados (${new Set(d.affectedCookies.map((item) => item.name)).size})`])]);
        for (const cookie of d.affectedCookies) cookies.append(o("div", { style: `padding:5px 0;color:${e.muted};overflow-wrap:anywhere;` }, [`${cookie.name} \xB7 ${cookie.issue === "missing-samesite" ? "sem SameSite" : "SameSite=None sem Secure"} \xB7 #${cookie.requestID} ${cookie.path ?? ""}`]));
        S.append(cookies);
      }
      const calls = o("div", { style: `margin-top:15px;padding-top:12px;border-top:1px solid ${e.border};` });
      calls.append(o("strong", { style: "display:block;font-size:12px;margin-bottom:8px;" }, [`Chamadas com este achado (${d.occurrences.length})`]));
      const callList = o("div", { style: `max-height:220px;overflow-y:auto;min-width:0;padding-right:4px;` });
      for (const occurrence of d.occurrences) {
        const row = o("div", { style: `display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid ${e.border};font-size:11px;min-width:0;` });
        const callLabel = `#${occurrence.requestID} \xB7 ${occurrence.path ?? d.path ?? "/"}`;
        row.append(o("span", { title: callLabel, style: `display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,monospace;color:${e.muted};` }, [callLabel]));
        const jump = o("button", { type: "button", style: `white-space:nowrap;border:1px solid ${e.border};background:${e.cardAlt};color:${e.text};border-radius:6px;padding:5px 8px;cursor:pointer;` }, ["Ver no History"]);
        jump.addEventListener("click", async () => {
          try {
            const id = Number(occurrence.requestID);
            if (!Number.isSafeInteger(id) || id < 1) throw new Error("ID de request inv\xE1lido");
            await s.httpHistory.setQuery(`id.eq:${id}`);
            await s.navigation.goTo({ id: "HTTPHistory" });
            setTimeout(() => {
              try {
                s.httpHistory.scrollTo(id);
              } catch {
              }
            }, 250);
          } catch (error) {
            s.window.showToast(`N\xE3o foi poss\xEDvel abrir o History: ${error instanceof Error ? error.message : String(error)}`, { variant: "error" });
          }
        });
        row.append(jump);
        callList.append(row);
      }
      calls.append(callList);
      S.append(calls);
      if (d.checkID === "java-deser-watch" && d.name === "JSF serialized ViewState observed" || ["jsf-deser-active-triage", "jsf-deser-dns-proof", "spring4shell-passive"].includes(d.checkID)) {
        const investigate = o("button", { type: "button", style: `margin-top:12px;padding:8px 11px;border:1px solid ${e.accent};border-radius:7px;background:${e.accentSoft};color:${e.text};font-weight:700;cursor:pointer;` }, [d.checkID === "jsf-deser-dns-proof" ? "Continuar para prova de execu\xE7\xE3o" : "Investigar ativamente este achado"]);
        investigate.addEventListener("click", () => void openFindingInvestigationDialog(s, d.id));
        S.append(investigate);
      }
    }
    if (d?.publicationError) S.append(o("p", { style: `color:${k.high};font-size:11px;` }, [`Falha ao publicar prova autom\xE1tica no Caido: ${d.publicationError}`]));
    if (d && d.validationStatus === "suspected") {
      const form = o("form", { style: `margin-top:18px;padding-top:14px;border-top:1px solid ${e.border};display:grid;grid-template-columns:minmax(0,1fr);gap:14px;min-width:0;` });
      form.dataset.offensiaConfirm = "";
      const severity = o("fieldset", { style: `box-sizing:border-box;min-width:0;margin:0;padding:0;border:0;` });
      severity.append(o("legend", { style: `padding:0;margin-bottom:7px;color:${e.text};font-size:12px;font-weight:600;` }, ["Criticidade confirmada"]));
      const severityOptions = o("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:7px;" });
      for (const [value, label] of [["low", "Baixa"], ["medium", "M\xE9dia"], ["high", "Alta"], ["critical", "Cr\xEDtica"]]) {
        const choice = o("label", { className: "offensia-severity-choice", style: `display:flex;align-items:center;gap:7px;min-width:0;padding:9px 10px;border:1px solid ${e.border};border-radius:8px;background:${e.cardAlt};color:${e.text};font-size:12px;cursor:pointer;` });
        choice.append(o("input", { type: "radio", name: "severity", value, required: true, style: `margin:0;accent-color:${k[value]};` }), label);
        severityOptions.append(choice);
      }
      severity.append(severityOptions);
      const evidence = o("textarea", { required: true, minLength: 15, rows: 4, placeholder: "Descreva a reprodu\xE7\xE3o e a evid\xEAncia de impacto (m\xEDnimo 15 caracteres)", style: `box-sizing:border-box;width:100%;padding:9px;background:${e.cardAlt};color:${e.text};border:1px solid ${e.border};border-radius:7px;font:inherit;resize:vertical;` });
      const message = o("p", { style: `margin:0;color:${k.high};font-size:11px;` });
      message.setAttribute("role", "status");
      const submit = o("button", { type: "submit", style: `box-sizing:border-box;width:100%;min-height:42px;padding:9px 12px;border:1px solid ${e.accent};border-radius:7px;background:${e.accent};color:#111721;font-weight:700;line-height:1.35;white-space:normal;cursor:pointer;` }, ["Confirmar vulnerabilidade e enviar ao Caido"]);
      form.append(o("strong", { style: "font-size:12px;" }, ["Confirma\xE7\xE3o manual"]), severity, o("label", { style: `display:grid;gap:7px;font-size:12px;font-weight:600;color:${e.text};` }, ["Prova reproduzida", evidence]), message, submit);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        submit.disabled = true;
        message.textContent = "Publicando a vulnerabilidade confirmada\u2026";
        try {
          await s.backend.confirmFinding(d.id, form.querySelector('input[name="severity"]:checked')?.value, evidence.value);
          Q = d.id;
          findingView = "confirmed";
          await O(true);
        } catch (error) {
          message.textContent = `N\xE3o foi poss\xEDvel confirmar: ${error instanceof Error ? error.message : String(error)}`;
          submit.disabled = false;
        }
      });
      S.append(form);
    }
    const groups = /* @__PURE__ */ new Map();
    for (const finding of v) {
      const host = findingHost(finding);
      if (!groups.has(host)) groups.set(host, []);
      groups.get(host).push(finding);
    }
    for (const [index, host] of [...groups.keys()].sort((a2, b2) => a2.localeCompare(b2)).entries()) {
      const items = groups.get(host);
      const groupKey = `${findingView}:${host}`;
      const group = o("details", { style: `background:${e.cardAlt};border:1px solid ${e.border};border-radius:10px;margin-bottom:10px;overflow:hidden;` });
      group.dataset.host = host;
      group.open = openFindingHosts.get(groupKey) ?? (index === 0 || items.some((item) => item.id === Q));
      const summary = o("summary", { style: `cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;color:${e.text};font-size:12px;font-weight:700;list-style:none;` }, [
        o("span", { style: "overflow-wrap:anywhere;min-width:0;font-family:ui-monospace,monospace;" }, [host]),
        o("span", { style: `flex:none;color:${e.muted};font-size:11px;` }, [`${items.length} achado(s) ${group.open ? "\u25BE" : "\u25B8"}`])
      ]);
      group.addEventListener("toggle", () => {
        openFindingHosts.set(groupKey, group.open);
        summary.lastChild.textContent = `${items.length} achado(s) ${group.open ? "\u25BE" : "\u25B8"}`;
      });
      const cards = o("div", { style: "padding:0 8px 2px;" });
      const hostScan = o("button", { type: "button", style: `margin:2px 10px 10px;padding:7px 10px;border:1px solid ${e.accent};border-radius:7px;background:${e.accentSoft};color:${e.text};font-size:11px;font-weight:700;cursor:pointer;` }, ["Scan ativo neste host"]);
      hostScan.addEventListener("click", async () => {
        hostScan.disabled = true;
        try {
          const ids = await s.backend.getHostRequests(host);
          if (!ids.length) throw new Error("Nenhuma request em scope encontrada no HTTP History para este host");
          await openActiveScanDialog(s, ids, { mode: "host", host });
        } catch (error) {
          s.window.showToast(`N\xE3o foi poss\xEDvel preparar o scan do host: ${error instanceof Error ? error.message : String(error)}`, { variant: "error" });
        } finally {
          hostScan.disabled = false;
        }
      });
      summary.addEventListener("click", () => {
        if (group.open || chartMotionPreference.matches) return;
        requestAnimationFrame(() => {
          if (group.isConnected && group.open) findingGroupAnimations.push(animate(cards, { opacity: [0, 1], y: [-4, 0], duration: 180, ease: "out(3)" }));
        });
      });
      for (const i of items) {
        const x = k[i.severity] ?? k.info, C = o("button", {
          type: "button",
          style: `display:block;width:100%;text-align:left;cursor:pointer;background:${Q === i.id ? e.cardAlt : e.card};border:1px solid ${Q === i.id ? x : e.border};border-left:4px solid ${x};border-radius:10px;padding:11px 14px;margin-bottom:9px;`
        });
        C.addEventListener("click", () => {
          Q = i.id, openFindingHosts.set(groupKey, true), se(t);
        }), C.append(
          o("div", { style: "display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin-bottom:5px;" }, [
            ce(i.severity),
            o("span", { style: `font-size:10px;color:${e.muted};` }, [validationLabel(i.validationStatus)])
          ]),
          o("div", { style: "display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:4px;" }, [
            o("strong", { style: `flex:1 1 180px;min-width:0;font-size:13px;line-height:1.35;color:${e.text};overflow-wrap:anywhere;` }, [i.name]),
            o("span", { style: `flex:none;font-size:10px;color:${e.muted};white-space:nowrap;` }, [`${i.occurrences.length} chamada(s)`])
          ]),
          o("div", { style: `font-size:11px;line-height:1.4;color:${e.muted};font-family:ui-monospace,monospace;overflow-wrap:anywhere;` }, [
            `${i.checkID} \xB7 ${i.host ?? ""}${i.path ?? ""}`
          ])
        ), cards.append(C);
      }
      group.append(summary, hostScan, cards);
      f.append(group);
    }
    c.append(f, S), m.append(c);
    if (focusedHost) f.querySelectorAll("details").forEach((group) => {
      if (group.dataset.host === focusedHost) group.querySelector("summary")?.focus({ preventScroll: true });
    });
  };
  let j = [], g;
  const me = [
    { id: "passive", label: "Passivo", detail: "Analisa somente o tr\xE1fego capturado. O menu n\xE3o inicia requests ativos." },
    { id: "light", label: "Leve", detail: "Or\xE7amento baixo; crawling e diret\xF3rios s\xF3 com opt-in no in\xEDcio do scan." },
    { id: "medium", label: "M\xE9dio", detail: "Or\xE7amento intermedi\xE1rio; escolha os checks em cada execu\xE7\xE3o." },
    { id: "aggressive", label: "Agressivo", detail: "Or\xE7amento maior; crawling e diret\xF3rios continuam desligados por padr\xE3o." },
    { id: "try-harder", label: "Try Harder", detail: "Or\xE7amento ampliado; a\xE7\xF5es de descoberta exigem escolha expl\xEDcita." },
    { id: "bug-bounty", label: "Bug Bounty", detail: "Or\xE7amento m\xE1ximo; a\xE7\xF5es de descoberta exigem escolha expl\xEDcita." }
  ], V = () => {
    const t = z.Scan;
    t.replaceChildren(), t.append(M("Perfil de scan"), o("p", { style: `color:${e.muted};font-size:12px;margin:0 0 14px;` }, [
      "Escolha o or\xE7amento. Ao iniciar pelo menu da request, selecione os checks desta execu\xE7\xE3o."
    ]));
    const m = o("div", { style: "display:flex;gap:14px;flex-wrap:wrap;margin:0 0 18px;" });
    ((n, v, c, f, S) => {
      const d = o("label", { style: `display:grid;gap:6px;min-width:170px;color:${e.muted};font-size:12px;` }, [n]), i = o("input", {
        type: "number",
        min: String(c),
        max: String(f),
        step: "1",
        value: String(S),
        style: `background:${e.card};color:${e.text};border:1px solid ${e.border};border-radius:8px;padding:9px 11px;`
      });
      i.addEventListener("change", () => {
        const x = Number(i.value);
        if (!Number.isInteger(x) || x < c || x > f || !g) {
          i.value = String(S);
          return;
        }
        s.backend.updateUserConfig({ defaults: { ...g.defaults, [v]: x } }).then((C) => {
          g = C, V();
        }).catch(() => {
          i.value = String(S);
        });
      }), d.append(i), m.append(d);
    })("Threads (checks simult\xE2neos)", "concurrentChecks", 1, 4, (g == null ? void 0 : g.defaults.concurrentChecks) ?? 1), t.append(m), t.append(o("p", { style: `color:${e.muted};font-size:11.5px;margin:0 0 14px;` }, ["O perfil limita volume e profundidade quando voc\xEA escolhe crawling; Threads controla apenas checks simult\xE2neos."]));
    for (const n of me) {
      const v = (g == null ? void 0 : g.scanMode) === n.id, c = o("button", {
        type: "button",
        style: `display:block;width:100%;text-align:left;padding:13px 15px;margin-bottom:8px;border-radius:10px;cursor:pointer;background:${v ? e.accentSoft : e.card};border:1px solid ${v ? e.accent : e.border};color:${e.text};`
      });
      c.append(
        o("strong", { style: `display:block;font-size:13px;color:${v ? e.accent : e.text};` }, [n.label, v ? " \xB7 selecionado" : ""]),
        o("span", { style: `display:block;margin-top:4px;font-size:11.5px;color:${e.muted};` }, [n.detail])
      ), c.addEventListener("click", () => {
        s.backend.updateUserConfig({ scanMode: n.id }).then((f) => {
          g = f, V();
        });
      }), t.append(c);
    }
  };
  let F = "";
  const X = () => {
    const t = z.Checks;
    t.replaceChildren();
    const m = j.filter((c) => c.type === "active"), h = j.filter((c) => c.type === "passive"), w = o("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;flex-wrap:wrap;" });
    w.append(M(`Checks Registrados (${j.length})`));
    const a = o("input", {
      value: F,
      placeholder: "Filtrar checks\u2026",
      style: `padding:6px 11px;font-size:12.5px;border:1px solid ${e.border};border-radius:8px;background:${e.bg};color:${e.text};min-width:200px;outline:none;`
    });
    a.addEventListener("input", () => {
      F = a.value.toLowerCase(), X(), a.focus();
    }), w.append(a), t.append(w);
    const n = o("div", { style: "display:flex;gap:8px;margin-bottom:14px;" }, [
      o("span", { style: `font-size:11.5px;color:${k.high};background:rgba(251,146,60,.12);border:1px solid rgba(251,146,60,.3);border-radius:7px;padding:3px 10px;` }, [`${m.length} ativos`]),
      o("span", { style: `font-size:11.5px;color:${e.blueText};background:rgba(59,130,246,.12);border:1px solid rgba(59,130,246,.3);border-radius:7px;padding:3px 10px;` }, [`${h.length} passivos`])
    ]);
    t.append(n), t.append(o("p", { style: `color:${e.muted};font-size:11.5px;margin:0 0 13px;` }, [
      "Checks desativados aqui n\xE3o ficam dispon\xEDveis na escolha de cada scan. Crawling e diret\xF3rios exigem opt-in separado em cada execu\xE7\xE3o."
    ]));
    const v = (c, f, S) => {
      const d = f.filter((x) => !F || x.name.toLowerCase().includes(F) || x.id.toLowerCase().includes(F) || x.tags.some((C) => C.includes(F))).sort((x, C) => x.name.localeCompare(C.name));
      if (d.length === 0) return;
      t.append(o("div", { style: `font-size:11px;font-weight:700;color:${S};text-transform:uppercase;letter-spacing:.05em;margin:4px 0 8px;` }, [`${c} (${d.length})`]));
      const i = o("div", { style: `background:${e.card};border:1px solid ${e.border};border-radius:12px;overflow:hidden;margin-bottom:16px;` });
      d.forEach((x, C) => {
        var re;
        const B = o("div", {
          style: `display:flex;align-items:center;gap:11px;padding:9px 14px;${C > 0 ? `border-top:1px solid ${e.border};` : ""}`
        });
        B.append(
          o("span", { style: `width:7px;height:7px;border-radius:50%;background:${S};flex:none;` }),
          o("span", { style: `font-size:12.5px;color:${e.text};flex:1;` }, [x.name]),
          ...[...x.severities].sort((D, Y) => (W[D] ?? 9) - (W[Y] ?? 9)).map((D) => o("span", {
            style: `width:9px;height:9px;border-radius:50%;background:${k[D] ?? k.info};flex:none;`,
            title: D
          }))
        );
        const R = x.type === "active" ? g == null ? void 0 : g.activeOverrides : g == null ? void 0 : g.passive.overrides, ie = ((re = R == null ? void 0 : R[x.id]) == null ? void 0 : re.enabled) !== false, _ = o("input", {
          type: "checkbox",
          checked: ie,
          title: `${ie ? "Desativar" : "Ativar"} ${x.name}`,
          style: `margin-left:12px;accent-color:${e.accent};cursor:pointer;`
        });
        _.addEventListener("change", () => {
          if (!g) return;
          const D = { ...R, [x.id]: { enabled: _.checked } }, Y = x.type === "active" ? { activeOverrides: D } : { passive: { ...g.passive, overrides: D } };
          s.backend.updateUserConfig(Y).then((fe) => {
            g = fe, X();
          });
        }), B.append(_), i.append(B);
      }), t.append(i);
    };
    v("Ativos", m, k.high), v("Passivos", h, e.blueText);
  }, ge = (result) => {
    const m = z.Logs;
    const logs = result.entries;
    m.replaceChildren(), m.append(M("Tr\xE1fego do scan"), o("p", {
      style: `color:${e.muted};font-size:12px;margin:0 0 14px;`
    }, [`${result.total} chamadas de checks ativos e passivos neste projeto. Cada linha mostra m\xE9todo, host, path, status, dura\xE7\xE3o e ID salvo no Caido; corpos e query strings n\xE3o s\xE3o duplicados neste log. Para ver a request no Caido, abra Search \u2192 Advanced \u2192 Source e marque Plugin. Requests do plugin n\xE3o aparecem no HTTP History.`]));
    const h = [...logs].sort((a, n) => n.at - a.at || n.id - a.id);
    if (h.length === 0) {
      m.append(N("Nenhuma chamada do plugin registrada neste projeto."));
      return;
    }
    const w = o("div", { style: `background:${e.card};border:1px solid ${e.border};border-radius:12px;overflow:hidden;` });
    h.forEach((n, v) => {
      const c = n.status === "completed" ? e.greenText : n.status === "failed" ? k.high : e.accent, f = o("div", { style: `padding:10px 14px;${v ? `border-top:1px solid ${e.border};` : ""}` });
      f.append(
        o("div", { style: "display:flex;align-items:center;gap:9px;flex-wrap:wrap;" }, [
          o("strong", { style: `font-size:11px;color:${c};font-family:ui-monospace,monospace;` }, [n.method]),
          o("span", { style: `color:${e.text};font-size:12px;font-family:ui-monospace,monospace;overflow-wrap:anywhere;flex:1;` }, [`${n.host}${n.path}`]),
          o("span", { style: `color:${c};font-size:11px;font-weight:700;` }, [
            n.status === "pending" ? "AGUARDANDO" : n.status === "failed" ? n.error ?? "FALHOU" : `HTTP ${n.responseCode ?? "?"}`
          ])
        ]),
        o("div", { style: `color:${e.faint};font-size:10.5px;margin-top:4px;` }, [
          `${new Date(n.at).toLocaleTimeString()} \xB7 ${n.sessionID} \xB7 ${n.checkID}` + (n.requestID ? ` \xB7 Caido #${n.requestID}` : "") + (n.status === "completed" ? ` \xB7 ${n.responseBytes ?? 0} bytes \xB7 ${n.durationMs ?? 0} ms` : n.durationMs !== void 0 ? ` \xB7 ${n.durationMs} ms` : "")
        ])
      ), w.append(f);
    }), m.append(w);
    if (h.length < result.total) {
      const more = o("button", { type: "button", style: `display:block;margin:14px auto;padding:8px 14px;border:1px solid ${e.border};border-radius:8px;background:${e.cardAlt};color:${e.text};cursor:pointer;` }, [`Mostrar mais (${h.length}/${result.total})`]);
      more.addEventListener("click", () => {
        visibleLogs += 200;
        O();
      });
      m.append(more);
    }
  };
  (async () => {
    try {
      [j, g] = await Promise.all([s.backend.getChecks(), s.backend.getUserConfig()]), X(), V();
    } catch {
      z.Checks.append(N("N\xE3o foi poss\xEDvel carregar os checks."));
    }
  })();
  let K2 = 0;
  let visibleLogs = 200;
  let findingsSignature = "";
  const O = async (force = false) => {
    try {
      const [t, m, h, logs] = await Promise.all([
        s.backend.getScanSessions(),
        s.backend.getQueueTasks(),
        s.backend.getFindings(),
        L === "Logs" ? s.backend.getRequestLogs(visibleLogs) : Promise.resolve({ total: 0, entries: [] })
      ]);
      le(t, m), K2 = 0, L === "Dashboard" && ue(t, h);
      if (L === "Findings") {
        const signature = JSON.stringify(h);
        if ((force || signature !== findingsSignature) && (force || !document.activeElement?.closest?.("[data-offensia-confirm]"))) {
          findingsSignature = signature;
          se(h);
        }
      }
      L === "Logs" && ge(logs);
    } catch {
      K2 += 1, K2 >= 3 && (b.textContent = "Sem conex\xE3o com o backend do OffensIA", b.style.color = k.high, A.style.borderLeftColor = k.high, q.textContent = "Aguardando reconex\xE3o");
    }
  };
  return O(), setInterval(() => void O(), 1500), te("Dashboard"), p;
}
function renderOobSetup(s, container) {
  const fieldStyle = `box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid ${e.border};border-radius:8px;background:${e.card};color:${e.text};font-size:12px;`;
  const section = o("section", { style: `max-width:690px;padding:18px;border:1px solid ${e.border};border-radius:12px;background:${e.cardAlt};` });
  section.append(o("h2", { style: "margin:0 0 8px;font-size:17px;" }, ["Setup \xB7 callbacks DNS"]));
  section.append(o("p", { style: `margin:0 0 17px;color:${e.muted};font-size:12px;line-height:1.5;` }, [
    "Configure o dom\xEDnio que receber\xE1 as consultas DNS geradas pelos checks ativos. A URL da API serve para consultar os callbacks recebidos; ela n\xE3o altera o resolvedor DNS do alvo. Nenhuma prova DNS \xE9 enviada sem selecionar o m\xF3dulo ativo no scan."
  ]));
  const makeField = (label, placeholder, type = "text") => {
    const input = o("input", { type, placeholder, style: fieldStyle });
    const wrapper = o("label", { style: `display:block;margin-bottom:14px;color:${e.text};font-size:12px;font-weight:600;` }, [label, input]);
    input.style.marginTop = "6px";
    section.append(wrapper);
    return input;
  };
  const zone = makeField("Dom\xEDnio DNS de callback", "exemplo: zona.seu-servico-oob.com");
  const apiURL = makeField("URL HTTPS da API de callbacks", "https://api.exemplo.com/events?zone={zone}", "url");
  const apiKey = makeField("Chave da API (opcional)", "Deixe em branco para manter a chave salva", "password");
  apiKey.autocomplete = "new-password";
  const keyState = o("p", { style: `margin:-7px 0 12px;color:${e.muted};font-size:11px;` }, [""]);
  const clearKey = o("input", { type: "checkbox" });
  const clearLabel = o("label", { style: `display:flex;gap:7px;align-items:center;color:${e.muted};font-size:11px;` }, [clearKey, "Remover chave salva"]);
  const save = o("button", { type: "button", style: `margin-top:16px;padding:9px 15px;border:0;border-radius:8px;background:${e.accent};color:#111721;font-weight:700;cursor:pointer;` }, ["Salvar configura\xE7\xE3o"]);
  const status = o("p", { role: "status", style: `min-height:16px;color:${e.muted};font-size:11px;` }, [""]);
  section.append(keyState, clearLabel, save, status);
  container.append(section);
  void s.backend.getOobSettings().then((settings) => {
    zone.value = settings.zone;
    apiURL.value = settings.apiURL;
    keyState.textContent = settings.hasApiKey ? "H\xE1 uma chave salva no armazenamento local do plugin." : "Nenhuma chave salva.";
  }).catch((error) => {
    status.textContent = `N\xE3o foi poss\xEDvel carregar a configura\xE7\xE3o: ${error instanceof Error ? error.message : String(error)}`;
  });
  save.addEventListener("click", async () => {
    save.disabled = true;
    status.textContent = "Salvando\u2026";
    try {
      const settings = await s.backend.saveOobSettings({ zone: zone.value, apiURL: apiURL.value, apiKey: apiKey.value, clearApiKey: clearKey.checked });
      zone.value = settings.zone;
      apiURL.value = settings.apiURL;
      apiKey.value = "";
      clearKey.checked = false;
      keyState.textContent = settings.hasApiKey ? "H\xE1 uma chave salva no armazenamento local do plugin." : "Nenhuma chave salva.";
      status.textContent = "Configura\xE7\xE3o OOB salva.";
    } catch (error) {
      status.textContent = `Erro: ${error instanceof Error ? error.message : String(error)}`;
    } finally {
      save.disabled = false;
    }
  });
}
var activeScanDialog;
async function openFindingInvestigationDialog(s, findingID) {
  if (activeScanDialog) {
    activeScanDialog.focus();
    return;
  }
  let plan, settings, config;
  try {
    [plan, settings, config] = await Promise.all([
      s.backend.getFindingInvestigation(findingID),
      s.backend.getOobSettings(),
      s.backend.getUserConfig()
    ]);
  } catch (cause) {
    s.window.showToast(`Investiga\xE7\xE3o indispon\xEDvel: ${cause instanceof Error ? cause.message : String(cause)}`, { variant: "error" });
    return;
  }
  if (!plan.occurrences.length) {
    s.window.showToast("Nenhuma request original em scope est\xE1 dispon\xEDvel para este achado.", { variant: "error" });
    return;
  }
  const dialog = o("dialog", { className: "offensia-scan-dialog", style: "border:0;padding:0;background:transparent;color:#e6e9ef;width:min(660px,calc(100vw - 24px));max-width:none;max-height:calc(100dvh - 24px);overflow:visible;" });
  const backdropStyle = o("style", {}, [".offensia-scan-dialog::backdrop{background:rgba(5,9,16,.78)}"]);
  const panel = o("div", { style: `box-sizing:border-box;max-height:calc(100dvh - 24px);overflow-y:auto;padding:clamp(16px,3vw,24px);background:${e.bg};border:1px solid ${e.border};border-radius:15px;box-shadow:0 24px 80px rgba(0,0,0,.5);` });
  const title = o("h2", { style: "margin:0 0 7px;font-size:18px;line-height:1.3;overflow-wrap:anywhere;" }, [`Investigar: ${plan.name}`]);
  title.id = "offensia-investigation-title";
  dialog.setAttribute("aria-labelledby", title.id);
  const intro = o("p", { style: `margin:0 0 15px;color:${e.muted};font-size:12px;line-height:1.5;` }, [
    plan.kind === "jsf" ? "Escolha uma request original e avance por etapas. A prova DNS confirma processamento do objeto; a prova de comando exige DNS confirmado na mesma request e novo opt-in." : "Esta valida\xE7\xE3o tenta a prova JSP de Spring4Shell somente na request escolhida. Ela pode alterar o log do Tomcat e deixar um arquivo tempor\xE1rio."
  ]);
  const targetLabel = o("label", { style: `display:grid;gap:6px;margin-bottom:14px;color:${e.text};font-size:12px;font-weight:700;` }, ["Request original"]);
  const target = o("select", { style: `box-sizing:border-box;min-width:0;width:100%;padding:9px 10px;background:${e.card};color:${e.text};border:1px solid ${e.border};border-radius:8px;font-size:12px;` });
  for (const item of plan.occurrences) target.append(o("option", { value: String(item.requestID) }, [`#${item.requestID} \xB7 ${item.method} ${item.path}${plan.kind === "jsf" && !item.proofEligible ? " \xB7 sem POST jsf_tree_64" : ""}`]));
  target.value = String(plan.occurrences.find((item) => item.proofEligible && item.dnsConfirmed)?.requestID ?? plan.occurrences.find((item) => item.proofEligible)?.requestID ?? plan.occurrences[0].requestID);
  targetLabel.append(target);
  const stageArea = o("fieldset", { style: "border:0;padding:0;margin:0;min-width:0;" });
  stageArea.append(o("legend", { style: `padding:0;margin-bottom:7px;font-size:12px;font-weight:700;color:${e.text};` }, ["Etapa de valida\xE7\xE3o"]));
  const stageDefinitions = plan.kind === "jsf" ? [
    ["triage", "Triagem do formul\xE1rio", "GET da p\xE1gina JSF; confirma somente que o campo continua exposto."],
    ["dns", "Prova de desserializa\xE7\xE3o por DNS", "Uma POST com objeto URLDNS; exige callback \xFAnico na zona configurada."],
    ["rce", "Prova de execu\xE7\xE3o de comando", "CC6 com whoami fixo; s\xF3 ap\xF3s DNS confirmado para a mesma request."]
  ] : [["jsp", "Prova JSP de Spring4Shell", "Tenta grava\xE7\xE3o de JSP de marcador e restaura\xE7\xE3o do log; requer opt-in."]];
  const stageInputs = /* @__PURE__ */ new Map();
  for (const [id, label, detail] of stageDefinitions) {
    const input = o("input", { type: "radio", name: `investigation-stage-${findingID}`, value: id, style: `margin:2px 0 0;accent-color:${e.accent};flex:none;` });
    const row = o("label", { style: `display:flex;gap:9px;align-items:flex-start;padding:10px;margin-bottom:7px;background:${e.card};border:1px solid ${e.border};border-radius:8px;cursor:pointer;` }, [input, o("span", { style: "min-width:0;" }, [o("strong", { style: "display:block;font-size:12px;" }, [label]), o("small", { style: `display:block;margin-top:3px;color:${e.muted};font-size:11px;line-height:1.4;` }, [detail])])]);
    stageInputs.set(id, { input, row });
    stageArea.append(row);
  }
  const consent = o("input", { type: "checkbox", style: `margin:2px 0 0;accent-color:${e.accent};flex:none;` });
  const consentText = o("span", { style: "font-size:11px;line-height:1.45;" });
  const consentRow = o("label", { style: `display:none;gap:9px;align-items:flex-start;margin:12px 0;padding:11px;border:1px solid ${e.accent};border-radius:8px;background:${e.accentSoft};color:${e.text};cursor:pointer;` }, [consent, consentText]);
  const note = o("p", { style: `margin:12px 0;color:${e.muted};font-size:11px;line-height:1.5;` });
  const error = o("p", { role: "status", style: `min-height:16px;margin:10px 0;color:${k.high};font-size:11px;` });
  const cancel = o("button", { type: "button", style: `padding:9px 13px;border:1px solid ${e.border};border-radius:8px;background:${e.cardAlt};color:${e.text};cursor:pointer;` }, ["Cancelar"]);
  const start = o("button", { type: "button", style: `padding:9px 13px;border:1px solid ${e.accent};border-radius:8px;background:${e.accent};color:#111721;font-weight:700;cursor:pointer;` }, ["Iniciar esta etapa"]);
  const footer = o("div", { style: "display:flex;justify-content:flex-end;gap:9px;flex-wrap:wrap;" }, [cancel, start]);
  panel.append(title, intro, targetLabel, stageArea, consentRow, note, error, footer);
  dialog.append(panel);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let openingAnimation, busy = false, closed = false;
  const stopMotion = () => {
    if (reducedMotion.matches) {
      openingAnimation?.cancel();
      panel.style.opacity = "1";
      panel.style.transform = "none";
    }
  };
  const close = () => {
    if (closed || busy) return;
    closed = true;
    activeScanDialog = void 0;
    openingAnimation?.cancel();
    reducedMotion.removeEventListener("change", stopMotion);
    dialog.close();
    dialog.remove();
    backdropStyle.remove();
  };
  const refresh = () => {
    const item = plan.occurrences.find((occurrence) => String(occurrence.requestID) === target.value);
    for (const [id, entry] of stageInputs) {
      entry.input.disabled = id === "triage" ? !item?.triageEligible : id === "dns" ? !item?.proofEligible : id === "rce" ? !item?.proofEligible || !item?.dnsConfirmed : false;
      entry.row.style.opacity = entry.input.disabled ? ".5" : "1";
      entry.row.style.cursor = entry.input.disabled ? "not-allowed" : "pointer";
      if (entry.input.disabled) entry.input.checked = false;
    }
    if (![...stageInputs.values()].some((entry) => entry.input.checked)) {
      const preferred = item?.dnsConfirmed ? "rce" : item?.proofEligible ? "dns" : item?.triageEligible ? "triage" : "jsp";
      if (stageInputs.get(preferred) && !stageInputs.get(preferred).input.disabled) stageInputs.get(preferred).input.checked = true;
    }
    const stage = [...stageInputs].find(([, entry]) => entry.input.checked)?.[0];
    const risky = stage === "rce" || stage === "jsp";
    consentRow.style.display = risky ? "flex" : "none";
    if (!risky) consent.checked = false;
    consentText.textContent = stage === "rce" ? "Autorizo esta prova CC6 com whoami fixo. O resultado pode ser enviado como label DNS \xE0 zona OOB configurada." : "Autorizo a grava\xE7\xE3o tempor\xE1ria do JSP de marcador e a altera\xE7\xE3o do log do Tomcat nesta request.";
    const needsOob = stage === "dns" || stage === "rce";
    note.textContent = !item?.proofEligible && plan.kind === "jsf" ? "Esta request n\xE3o \xE9 uma POST com jsf_tree_64. Escolha uma chamada original apta para a prova DNS/RCE." : needsOob && !settings?.zone ? "Configure a zona e a API de callbacks na aba Setup antes desta prova." : stage === "rce" ? "A etapa RCE s\xF3 confirma se o callback trouxer marcador e sa\xEDda vinculados \xE0 tentativa. Aus\xEAncia de callback n\xE3o prova seguran\xE7a." : "Apenas a etapa escolhida ser\xE1 executada nesta request; n\xE3o h\xE1 crawling nem wordlist.";
    start.disabled = busy || !stage || config.scanMode === "passive" || needsOob && !settings?.zone || risky && !consent.checked;
    start.style.opacity = start.disabled ? ".5" : "1";
    start.textContent = busy ? "Iniciando\u2026" : "Iniciar esta etapa";
    return stage;
  };
  target.addEventListener("change", () => {
    consent.checked = false;
    refresh();
  });
  for (const { input } of stageInputs.values()) input.addEventListener("change", () => {
    consent.checked = false;
    refresh();
  });
  consent.addEventListener("change", refresh);
  cancel.addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  start.addEventListener("click", async () => {
    if (start.disabled || busy) return;
    const stage = refresh();
    busy = true;
    error.textContent = "";
    refresh();
    try {
      await s.backend.startFindingInvestigation(findingID, Number(target.value), stage, consent.checked);
      busy = false;
      close();
      s.window.showToast("Etapa de investiga\xE7\xE3o ativa iniciada para a request escolhida.", { variant: "success" });
    } catch (cause) {
      error.textContent = `Etapa n\xE3o iniciada: ${cause instanceof Error ? cause.message : String(cause)}`;
    } finally {
      busy = false;
      if (!closed) refresh();
    }
  });
  refresh();
  document.head.append(backdropStyle);
  document.body.append(dialog);
  activeScanDialog = dialog;
  dialog.showModal();
  reducedMotion.addEventListener("change", stopMotion);
  if (!reducedMotion.matches) openingAnimation = animate(panel, { opacity: [0, 1], y: [8, 0], duration: 180, ease: "out(3)" });
}
async function openActiveScanDialog(s, requestIDs, context = {}) {
  if (activeScanDialog) {
    activeScanDialog.focus();
    return;
  }
  let checks;
  let config;
  try {
    [checks, config] = await Promise.all([s.backend.getChecks(), s.backend.getUserConfig()]);
  } catch {
    s.window.showToast("N\xE3o foi poss\xEDvel carregar os checks para este scan.", { variant: "error" });
    return;
  }
  const dialog = o("dialog", {
    className: "offensia-scan-dialog",
    style: "border:0;padding:0;background:transparent;color:#e6e9ef;width:min(760px,calc(100vw - 24px));max-width:none;max-height:calc(100dvh - 24px);overflow:visible;"
  });
  dialog.setAttribute("aria-labelledby", "offensia-scan-title");
  const backdropStyle = o("style", {}, [".offensia-scan-dialog::backdrop{background:rgba(5,9,16,.78)}"]);
  const panel = o("div", {
    style: `background:${e.bg};border:1px solid ${e.border};border-radius:16px;padding:clamp(16px,3vw,25px);box-shadow:0 24px 80px rgba(0,0,0,.5);max-height:calc(100dvh - 24px);overflow-y:auto;box-sizing:border-box;`
  });
  const title = o("h2", { style: "margin:0 0 7px;font-size:19px;line-height:1.25;" }, ["Escolher a\xE7\xF5es do scan ativo"]);
  title.id = "offensia-scan-title";
  let scanRequestIDs = requestIDs;
  let scanMode = context.mode ?? "request";
  const introduction = o("p", { style: `margin:0 0 15px;color:${e.muted};font-size:12px;line-height:1.5;` }, [
    `${scanRequestIDs.length} ${scanRequestIDs.length === 1 ? "request selecionada" : "requests selecionadas"}. Escolha os m\xF3dulos para esta execu\xE7\xE3o; crawling e descoberta por wordlist continuam desligados.`
  ]);
  const modeBox = o("div", { style: `display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;` });
  if (context.mode !== "host" && context.mode !== "finding" && requestIDs.length === 1) {
    const hostMode = o("button", { type: "button", style: `padding:8px 11px;border:1px solid ${e.border};border-radius:7px;background:${e.cardAlt};color:${e.text};cursor:pointer;font-size:11px;` }, ["Usar todas as chamadas do host"]);
    hostMode.addEventListener("click", async () => {
      if (scanMode === "host") {
        scanRequestIDs = requestIDs;
        scanMode = "request";
        introduction.textContent = "Uma request selecionada. Escolha os m\xF3dulos para esta execu\xE7\xE3o.";
        hostMode.textContent = "Usar todas as chamadas do host";
        return;
      }
      hostMode.disabled = true;
      try {
        const host = await s.backend.getRequestHost(requestIDs[0]);
        scanRequestIDs = await s.backend.getHostRequests(host);
        if (!scanRequestIDs.length) throw new Error("Nenhuma request em scope");
        scanMode = "host";
        introduction.textContent = `Host ${host}: ${scanRequestIDs.length} request(s) do HTTP History. Escolha os m\xF3dulos para esta execu\xE7\xE3o.`;
        hostMode.textContent = "Voltar \xE0 chamada selecionada";
      } catch (error2) {
        s.window.showToast(`Host indispon\xEDvel: ${error2 instanceof Error ? error2.message : String(error2)}`, { variant: "error" });
      } finally {
        hostMode.disabled = false;
      }
    });
    modeBox.append(hostMode);
  }
  if (context.mode === "finding") introduction.textContent = `Achado ${context.finding.name} em ${context.finding.host}. Escolha os m\xF3dulos ativos para investigar esta chamada; nenhuma prova \xE9 executada sem iniciar o scan.`;
  if (context.mode === "host") introduction.textContent = `Host ${context.host}: ${scanRequestIDs.length} request(s) em scope. Escolha os m\xF3dulos ativos para investigar o host.`;
  const search = o("input", {
    type: "search",
    placeholder: "Filtrar checks por nome, ID ou tag\u2026",
    style: `box-sizing:border-box;width:100%;padding:10px 12px;margin-bottom:10px;background:${e.card};color:${e.text};border:1px solid ${e.border};border-radius:8px;font-size:12px;`
  });
  search.setAttribute("aria-label", "Filtrar checks do scan");
  const list = o("div", { style: `max-height:min(38dvh,360px);overflow-y:auto;border:1px solid ${e.border};border-radius:10px;background:${e.card};` });
  const entries = [];
  const suggestedFromFinding = context.finding?.checkID === "spring4shell-passive" ? ["spring4shell-jsp-proof"] : context.finding?.checkID === "java-deser-watch" ? ["jsf-deser-active-triage", "jsf-deser-dns-proof"] : context.finding?.checkID === "jsf-deser-dns-proof" ? ["jsf-deser-rce-proof"] : [];
  const isAvailable = (check) => {
    const overrides = check.type === "active" ? config.activeOverrides : config.passive?.overrides;
    return overrides?.[check.id]?.enabled !== false;
  };
  for (const check of checks.filter((item) => item.id !== "content-discovery").sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name))) {
    const input = o("input", { type: "checkbox", style: `flex:none;accent-color:${e.accent};margin-top:2px;` });
    input.disabled = !isAvailable(check);
    input.setAttribute("aria-label", `${check.name} (${check.type === "active" ? "ativo" : "passivo"})`);
    const row = o("label", {
      style: `display:flex;gap:10px;align-items:flex-start;padding:9px 12px;border-bottom:1px solid ${e.border};cursor:${input.disabled ? "not-allowed" : "pointer"};opacity:${input.disabled ? ".55" : "1"};`
    }, [input, o("span", { style: "min-width:0;" }, [
      o("strong", { style: `display:block;font-size:12px;color:${e.text};` }, [check.name]),
      o("span", { style: `display:block;margin-top:2px;font-size:10.5px;color:${e.muted};line-height:1.4;` }, [
        `${check.type === "active" ? "Ativo" : "Passivo"} \xB7 ${check.description}${input.disabled ? " \xB7 desativado na aba Checks" : ""}`
      ])
    ])]);
    entries.push({ check, input, row });
    list.append(row);
  }
  for (const { check, input } of entries) if (suggestedFromFinding.includes(check.id) && !input.disabled) input.checked = true;
  const findingNote = context.finding ? o("p", { style: `margin:0 0 12px;color:${e.muted};font-size:11px;line-height:1.5;` }, [
    context.finding.checkID === "java-deser-watch" ? "A triagem JSF usa uma GET informativa. A prova DNS envia um POST alterado e s\xF3 confirma quando a zona OOB recebe o callback. Configure a zona na aba Setup." : "O m\xF3dulo sugerido foi selecionado; confira o opt-in espec\xEDfico e os limites antes de iniciar."
  ]) : null;
  const makeOption = (label, detail, disabled) => {
    const input = o("input", { type: "checkbox", style: `flex:none;accent-color:${e.accent};margin-top:2px;` });
    input.disabled = disabled;
    input.setAttribute("aria-label", label);
    const row = o("label", { style: `display:flex;gap:10px;align-items:flex-start;margin:8px 0;color:${e.text};opacity:${disabled ? ".55" : "1"};font-size:12px;` }, [
      input,
      o("span", {}, [o("strong", { style: "display:block;" }, [label]), o("small", { style: `display:block;color:${e.muted};line-height:1.45;margin-top:3px;` }, [detail])])
    ]);
    return { input, row };
  };
  const discoveryDisabled = config.activeOverrides?.["content-discovery"]?.enabled === false;
  const spring4ShellProofID = "spring4shell-jsp-proof";
  const crawl = makeOption("Crawling", "Segue links, robots.txt e sitemap.xml dentro do scope e dos limites do perfil.", discoveryDisabled);
  const directory = makeOption("Descoberta por wordlist", "Testa caminhos de diret\xF3rios e arquivos; pode gerar dezenas ou centenas de requests.", discoveryDisabled);
  const login = makeOption("SQLi em login POST", "At\xE9 quatro tentativas por campo com credenciais sint\xE9ticas; pode acionar rate limit. Requer Form Link Attack.", false);
  const spring4ShellWrite = makeOption("Permitir prova Spring4Shell com grava\xE7\xE3o de JSP", "Requer selecionar o check Spring4Shell JSP Proof. Altera o log do Tomcat e pode deixar um arquivo JSP; a restaura\xE7\xE3o usa valores comuns, n\xE3o a configura\xE7\xE3o original customizada.", false);
  const jsfRce = makeOption("Permitir prova JSF de execu\xE7\xE3o de comando", "Requer prova DNS confirmada nesta rota, check JSF RCE selecionado e zona OOB configurada. Envia um gadget CC6 com o comando fixo whoami.", false);
  const options = o("section", { style: `margin-top:14px;padding:10px 13px;border:1px solid ${e.border};border-radius:10px;background:${e.cardAlt};` }, [
    o("h3", { style: "font-size:12px;margin:0 0 8px;" }, ["A\xE7\xF5es adicionais, sempre desligadas ao abrir"]),
    crawl.row,
    directory.row,
    login.row,
    spring4ShellWrite.row,
    jsfRce.row
  ]);
  const count = o("span", { style: `color:${e.muted};font-size:11.5px;` });
  const error = o("p", { style: `min-height:16px;margin:9px 0 0;color:${k.high};font-size:11.5px;` });
  const buttonStyle = `padding:9px 14px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;`;
  const selectVisible = o("button", { type: "button", style: `${buttonStyle}border:1px solid ${e.border};background:${e.cardAlt};color:${e.text};` }, ["Marcar vis\xEDveis"]);
  const clear = o("button", { type: "button", style: `${buttonStyle}border:1px solid ${e.border};background:${e.cardAlt};color:${e.text};` }, ["Limpar"]);
  const cancel = o("button", { type: "button", style: `${buttonStyle}border:1px solid ${e.border};background:${e.cardAlt};color:${e.text};` }, ["Cancelar"]);
  const start = o("button", { type: "button", style: `${buttonStyle}border:1px solid ${e.accent};background:${e.accent};color:#111721;` }, ["Iniciar scan"]);
  const toolbar = o("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin:9px 0 0;" }, [selectVisible, clear]);
  const footer = o("div", { style: "display:flex;gap:9px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:12px;" }, [
    count,
    o("div", { style: "display:flex;gap:8px;flex-wrap:wrap;" }, [cancel, start])
  ]);
  panel.append(title, introduction, modeBox, ...findingNote ? [findingNote] : [], search, list, toolbar, options, error, footer);
  dialog.append(panel);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let openingAnimation;
  let closed = false;
  let busy = false;
  const onMotionChange = () => {
    if (reducedMotion.matches) {
      openingAnimation?.cancel();
      panel.style.opacity = "1";
      panel.style.transform = "none";
    }
  };
  const close = () => {
    if (closed || busy) return;
    closed = true;
    activeScanDialog = void 0;
    openingAnimation?.cancel();
    reducedMotion.removeEventListener("change", onMotionChange);
    dialog.close();
    dialog.remove();
    backdropStyle.remove();
  };
  const refresh = () => {
    const selected = entries.filter(({ input }) => input.checked && !input.disabled).map(({ check }) => check.id);
    const formLinkSelected = selected.includes("form-link-attack");
    login.input.disabled = !formLinkSelected;
    if (!formLinkSelected) login.input.checked = false;
    const spring4ShellSelected = selected.includes(spring4ShellProofID);
    spring4ShellWrite.input.disabled = !spring4ShellSelected;
    if (!spring4ShellSelected) spring4ShellWrite.input.checked = false;
    const jsfRceSelected = selected.includes("jsf-deser-rce-proof");
    jsfRce.input.disabled = !jsfRceSelected;
    if (!jsfRceSelected) jsfRce.input.checked = false;
    const total = selected.length + Number(crawl.input.checked) + Number(directory.input.checked);
    count.textContent = `${total} ${total === 1 ? "a\xE7\xE3o escolhida" : "a\xE7\xF5es escolhidas"} \xB7 perfil ${config.scanMode}${spring4ShellSelected && !spring4ShellWrite.input.checked ? " \xB7 habilite a grava\xE7\xE3o de JSP" : ""}${jsfRceSelected && !jsfRce.input.checked ? " \xB7 habilite a prova RCE JSF" : ""}`;
    start.disabled = busy || total === 0 || config.scanMode === "passive" || spring4ShellSelected && !spring4ShellWrite.input.checked || jsfRceSelected && !jsfRce.input.checked;
    start.style.opacity = start.disabled ? ".5" : "1";
    start.textContent = busy ? "Iniciando\u2026" : "Iniciar scan";
    cancel.disabled = busy;
    return selected;
  };
  for (const { input } of entries) input.addEventListener("change", refresh);
  for (const option of [crawl, directory, login, spring4ShellWrite, jsfRce]) option.input.addEventListener("change", refresh);
  search.addEventListener("input", () => {
    const query = search.value.trim().toLowerCase();
    for (const { check, row } of entries) row.style.display = !query || `${check.name} ${check.id} ${check.description} ${check.tags.join(" ")}`.toLowerCase().includes(query) ? "flex" : "none";
  });
  selectVisible.addEventListener("click", () => {
    for (const { check, input, row } of entries) if (![spring4ShellProofID, "jsf-deser-rce-proof"].includes(check.id) && !input.disabled && row.style.display !== "none") input.checked = true;
    refresh();
  });
  clear.addEventListener("click", () => {
    for (const { input } of entries) input.checked = false;
    crawl.input.checked = directory.input.checked = login.input.checked = spring4ShellWrite.input.checked = jsfRce.input.checked = false;
    refresh();
  });
  cancel.addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  start.addEventListener("click", async () => {
    if (busy || start.disabled) return;
    const checkIDs = refresh();
    busy = true;
    error.textContent = "";
    refresh();
    try {
      await s.backend.startActiveScan(scanRequestIDs, {
        checkIDs,
        crawl: crawl.input.checked,
        directoryBruteforce: directory.input.checked,
        loginSqlProbes: login.input.checked,
        spring4ShellWriteProbe: spring4ShellWrite.input.checked,
        jsfRceProof: jsfRce.input.checked
      });
      busy = false;
      close();
      s.window.showToast("Scan ativo iniciado com as a\xE7\xF5es escolhidas.", { variant: "success" });
    } catch (cause) {
      error.textContent = `Scan n\xE3o iniciado: ${cause instanceof Error ? cause.message : String(cause)}`;
    } finally {
      busy = false;
      if (!closed) refresh();
    }
  });
  refresh();
  document.head.append(backdropStyle);
  document.body.append(dialog);
  dialog.showModal();
  activeScanDialog = dialog;
  search.focus();
  reducedMotion.addEventListener("change", onMotionChange);
  if (!reducedMotion.matches) openingAnimation = animate(panel, { opacity: [0, 1], y: [12, 0], duration: 200, ease: "out(3)" });
}
function $e(s) {
  const p = ke(s);
  s.navigation.addPage(de, { body: p }), s.sidebar.registerItem("OffensIA Scanner", de, { icon: "fas fa-radiation" }), s.commands.register(Z, {
    name: "Scan with OffensIA",
    group: "OffensIA Scanner",
    run: (u) => {
      const l = u.type === "RequestRowContext" ? u.requests.map((r) => r.id) : u.type === "RequestContext" && "id" in u.request ? [u.request.id] : [];
      if (l.length === 0) {
        s.window.showToast("Envie ou salve a request antes de iniciar o scan.", { variant: "error" });
        return;
      }
      void openActiveScanDialog(s, l);
    }
  }), s.menu.registerItem({
    type: "RequestRow",
    commandId: Z,
    leadingIcon: "fas fa-radiation"
  }), s.menu.registerItem({
    type: "Request",
    commandId: Z,
    leadingIcon: "fas fa-radiation"
  });
}
export {
  $e as init
};
