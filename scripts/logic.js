import { CURRENCY_DETAILS, DEFAULT_CURRENCY_RATES, UNIT_CATEGORIES, getCurrencyOptions, getModeMeta, getUnitLabel, isConverterMode } from './config.js';
import { getDefaultCurrencyUnits } from './currencyLocale.js';
import { getCurrentLocale, t } from './i18n.js';
import {
  createProgrammerState,
  createScientificState,
  createStandardState,
  getHistoryCollection,
  getMemoryCollection,
  persistCollections,
  replaceHistoryCollection,
  replaceMemoryCollection,
  state
} from './state.js';
import {
  solveGraphDerivativeWithCas,
  solveGraphExpressionWithCas
} from './graphAnalysisCas.js';
import { ensureNerdamerLoaded } from './nerdamer.js';
import { getGraphPaletteForSelection } from './themes.js';
import { formatExpressionText, formatNumber, getHexColorLuminance } from './utils.js';

// The standalone app subscribes to completed actions. The game HUDs share
// this math engine without importing browser storage or Steam services.
const inactive = () => {};
let track = inactive;
export function onCalculatorActivity(listener) {
  track = listener ?? inactive;
}

function invalidInputMessage() {
  return t('errors.invalidInput');
}

function cannotDivideByZeroMessage() {
  return t('errors.cannotDivideByZero');
}

function cannotModuloByZeroMessage() {
  return t('errors.cannotModuloByZero');
}

function invalidProgrammerOperationMessage() {
  return t('errors.invalidProgrammerOperation');
}

function localizeRuntimeErrorMessage(message) {
  if (message === 'Invalid input') {
    return invalidInputMessage();
  }
  if (message === 'Cannot divide by zero') {
    return cannotDivideByZeroMessage();
  }
  if (message === 'Overflow') {
    return t('errors.overflow');
  }
  return message || invalidInputMessage();
}

export function handleAction(action, value) {
  switch (state.mode) {
    case 'standard':
      handleStandardAction(action, value);
      break;
    case 'scientific':
      handleScientificAction(action, value);
      break;
    case 'programmer':
      handleProgrammerAction(action, value);
      break;
    default:
      break;
  }
}

function handleStandardAction(action, value) {
  const calc = state.standard;
  if (action === 'clear-all') {
    state.standard = createStandardState();
    return;
  }

  if (calc.error && !['clear-entry', 'clear-all'].includes(action)) {
    state.standard = createStandardState();
  }

  switch (action) {
    case 'digit':
      inputStandardDigit(value);
      break;
    case 'decimal':
      inputStandardDecimal();
      break;
    case 'operator':
      queueStandardOperator(value);
      break;
    case 'equals':
      evaluateStandardEquals();
      break;
    case 'negate':
      negateStandard();
      break;
    case 'percent':
      applyStandardPercent();
      break;
    case 'standard-unary':
      applyStandardUnary(value);
      break;
    case 'backspace':
      backspaceStandard();
      break;
    case 'clear-entry':
      clearEntryStandard();
      break;
    default:
      break;
  }
}

function inputStandardDigit(digit) {
  const calc = state.standard;
  if (calc.waitingForOperand || calc.justEvaluated) {
    if (calc.justEvaluated && !calc.operator) {
      resetStandardReplay(calc);
    }
    clearStandardPendingPercent(calc);
    calc.display = digit;
    calc.waitingForOperand = false;
    calc.justEvaluated = false;
    return;
  }
  calc.display = calc.display === '0' ? digit : `${calc.display}${digit}`;
}

function inputStandardDecimal() {
  const calc = state.standard;
  if (calc.waitingForOperand || calc.justEvaluated) {
    if (calc.justEvaluated && !calc.operator) {
      resetStandardReplay(calc);
    }
    clearStandardPendingPercent(calc);
    calc.display = '0.';
    calc.waitingForOperand = false;
    calc.justEvaluated = false;
    return;
  }
  if (!calc.display.includes('.')) {
    calc.display += '.';
  }
}

function queueStandardOperator(operator) {
  const calc = state.standard;
  const inputValue = getStandardDisplayNumber();
  if (calc.operator && (!calc.waitingForOperand || calc.pendingPercentValue != null)) {
    const operand = getStandardOperand(calc);
    const result = computeStandardBinary(calc.accumulator ?? 0, operand, calc.operator);
    if (result == null) {
      return;
    }
    calc.accumulator = result;
    calc.display = formatNumber(result);
  } else {
    calc.accumulator = inputValue;
  }
  calc.operator = operator;
  calc.expression = `${formatNumber(calc.accumulator)} ${operatorLabel(operator)}`;
  calc.lastOperand = null;
  calc.lastOperator = null;
  clearStandardPendingPercent(calc);
  calc.waitingForOperand = true;
  calc.justEvaluated = false;
}

function evaluateStandardEquals() {
  const calc = state.standard;
  if (!calc.operator || calc.accumulator == null) {
    if (!state.settings.repeatEquals || !calc.justEvaluated || !calc.lastOperator || calc.lastOperand == null) {
      return;
    }

    const left = getStandardDisplayNumber();
    const result = computeStandardBinary(left, calc.lastOperand, calc.lastOperator);
    if (result == null) {
      return;
    }

    pushHistory(`${formatNumber(left)} ${operatorLabel(calc.lastOperator)} ${formatNumber(calc.lastOperand)}`, formatNumber(result), 'standard');
    calc.display = formatNumber(result);
    calc.expression = `${formatNumber(left)} ${operatorLabel(calc.lastOperator)} ${formatNumber(calc.lastOperand)}`;
    calc.accumulator = result;
    clearStandardPendingPercent(calc);
    calc.waitingForOperand = true;
    calc.justEvaluated = true;
    return;
  }

  const operand = getStandardOperand(calc);
  const rawPercentValue = calc.pendingPercentValue;
  const result = computeStandardBinary(calc.accumulator, operand, calc.operator);
  if (result == null) {
    return;
  }
  const expression = rawPercentValue != null
    ? `${formatNumber(calc.accumulator)} ${operatorLabel(calc.operator)} ${formatNumber(rawPercentValue)}%`
    : `${formatNumber(calc.accumulator)} ${operatorLabel(calc.operator)} ${formatNumber(operand)}`;
  pushHistory(expression, formatNumber(result), 'standard');
  calc.display = formatNumber(result);
  calc.expression = expression;
  calc.accumulator = result;
  calc.lastOperand = operand;
  calc.lastOperator = calc.operator;
  calc.operator = null;
  clearStandardPendingPercent(calc);
  calc.waitingForOperand = true;
  calc.justEvaluated = true;
}

function negateStandard() {
  const calc = state.standard;
  if (calc.display === '0') {
    return;
  }
  if (calc.justEvaluated && !calc.operator) {
    const value = getStandardDisplayNumber();
    resetStandardReplay(calc);
    calc.accumulator = -value;
  }
  clearStandardPendingPercent(calc);
  calc.display = calc.display.startsWith('-') ? calc.display.slice(1) : `-${calc.display}`;
}

function applyStandardPercent() {
  const calc = state.standard;
  if (calc.accumulator == null || !calc.operator) {
    return;
  }
  track('hit', 55);
  calc.pendingPercentValue = parseDisplayNumber(calc.display);
  calc.expression = `${formatNumber(calc.accumulator)} ${operatorLabel(calc.operator)} ${formatNumber(calc.pendingPercentValue)}%`;
  calc.waitingForOperand = true;
  calc.justEvaluated = false;
  calc.lastOperand = null;
  calc.lastOperator = null;
}

function applyStandardUnary(action) {
  const calc = state.standard;
  const current = getStandardDisplayNumber();
  if (calc.justEvaluated && !calc.operator) {
    resetStandardReplay(calc);
  }
  clearStandardPendingPercent(calc);
  let result;
  let expression;
  if (action === 'reciprocal') {
    if (current === 0) {
      setStandardError(cannotDivideByZeroMessage());
      return;
    }
    result = 1 / current;
    expression = `1/(${formatNumber(current)})`;
  } else if (action === 'square') {
    result = current ** 2;
    expression = `sqr(${formatNumber(current)})`;
  } else if (action === 'sqrt') {
    if (current < 0) {
      setStandardError(invalidInputMessage());
      return;
    }
    result = Math.sqrt(current);
    expression = `√(${formatNumber(current)})`;
  }
  if (!Number.isFinite(result)) {
    setStandardError(t('errors.overflow'));
    return;
  }
  track('unary', { action, operand: current });
  calc.display = formatNumber(result);
  calc.expression = expression;
  if (!calc.operator) calc.accumulator = result;
  calc.waitingForOperand = false;
  calc.justEvaluated = true;
  pushHistory(expression, calc.display, 'standard');
}

function backspaceStandard() {
  const calc = state.standard;
  if (calc.waitingForOperand || calc.justEvaluated) {
    return;
  }
  calc.display = calc.display.length > 1 ? calc.display.slice(0, -1) : '0';
  if (calc.display === '-' || calc.display === '-0') {
    calc.display = '0';
  }
}

function clearEntryStandard() {
  state.standard.display = '0';
  state.standard.error = false;
  state.standard.waitingForOperand = false;
  state.standard.justEvaluated = false;
  state.standard.lastOperand = null;
  state.standard.lastOperator = null;
  clearStandardPendingPercent(state.standard);
}

function setStandardError(message) {
  state.standard.display = message;
  state.standard.error = true;
  state.standard.operator = null;
  state.standard.accumulator = null;
  state.standard.lastOperand = null;
  state.standard.lastOperator = null;
  clearStandardPendingPercent(state.standard);
  state.standard.waitingForOperand = false;
}

function resetStandardReplay(calc) {
  calc.expression = '';
  calc.accumulator = null;
  calc.lastOperand = null;
  calc.lastOperator = null;
  calc.operator = null;
  clearStandardPendingPercent(calc);
}

function clearStandardPendingPercent(calc) {
  calc.pendingPercentValue = null;
}

function getStandardOperand(calc) {
  const value = calc.waitingForOperand
    ? (calc.pendingPercentValue ?? calc.lastOperand ?? parseDisplayNumber(calc.display))
    : parseDisplayNumber(calc.display);

  if (calc.pendingPercentValue == null) {
    return value;
  }

  if (calc.operator === '*' || calc.operator === '/') {
    return value / 100;
  }

  return ((calc.accumulator ?? 0) * value) / 100;
}

function getStandardDisplayNumber() {
  const calc = state.standard;
  return calc.justEvaluated && !calc.operator && calc.accumulator != null
    ? calc.accumulator
    : parseDisplayNumber(calc.display);
}

function computeStandardBinary(left, right, operator) {
  if (operator === '/' && right === 0) {
    track('hit', 96);
    setStandardError(cannotDivideByZeroMessage());
    return null;
  }
  let result = right;
  if (operator === '+') result = left + right;
  if (operator === '-') result = left - right;
  if (operator === '*') result = left * right;
  if (operator === '/') result = left / right;
  if (!Number.isFinite(result)) {
    setStandardError(t('errors.overflow'));
    return null;
  }
  return result;
}

function handleScientificAction(action, value) {
  const calc = state.scientific;
  if (!['toggle-scientific-menu', 'toggle-scientific-hyp', 'toggle-shift'].includes(action)) {
    calc.openMenu = null;
  }

  if (action === 'clear-all') {
    state.scientific = createScientificState(calc);
    return;
  }

  if (action === 'toggle-scientific-menu') {
    calc.openMenu = calc.openMenu === value ? null : value;
    if (calc.openMenu !== 'trig') {
      calc.isHyperbolic = false;
    }
    return;
  }

  if (action === 'toggle-shift') {
    calc.isShifted = !calc.isShifted;
    return;
  }

  if (action === 'toggle-scientific-hyp') {
    calc.isHyperbolic = !calc.isHyperbolic;
    return;
  }

  if (action === 'set-angle') {
    calc.angle = value;
    calc.display = formatScientificDisplay(getScientificDisplayNumber(), calc.display);
    return;
  }

  if (action === 'cycle-angle') {
    const nextAngle = {
      DEG: 'RAD',
      RAD: 'GRAD',
      GRAD: 'DEG'
    }[calc.angle] ?? 'DEG';
    calc.angle = nextAngle;
    calc.display = formatScientificDisplay(getScientificDisplayNumber(), calc.display);
    return;
  }

  if (action === 'toggle-fe') {
    calc.isExponentialFormat = !calc.isExponentialFormat;
    calc.display = formatScientificDisplay(getScientificDisplayNumber(), calc.display);
    return;
  }

  if (calc.error && !['clear-all', 'clear-entry'].includes(action)) {
    state.scientific = createScientificState(calc);
  }

  switch (action) {
    case 'digit':
      appendScientificDigit(value);
      break;
    case 'decimal':
      appendScientificDecimal();
      break;
    case 'operator':
      appendScientificOperator(value);
      break;
    case 'paren':
      appendScientificParen(value);
      break;
    case 'constant':
      appendScientificConstant(value);
      break;
    case 'scientific-unary':
      applyScientificUnary(value);
      break;
    case 'negate':
      applyScientificUnary('negate');
      break;
    case 'backspace':
      scientificBackspace();
      break;
    case 'clear-entry':
      clearEntryScientific();
      break;
    case 'equals':
      evaluateScientificEquals();
      break;
    default:
      break;
  }
}

function appendScientificDigit(digit) {
  const calc = state.scientific;
  if (calc.justEvaluated) {
    calc.expression = '';
    clearScientificReplay(calc);
    calc.justEvaluated = false;
  }
  if (needsImplicitMultiplyBeforeScientificNumericToken(calc.expression)) {
    calc.expression += ' * ';
  }
  calc.expression += digit;
  calc.display = scientificDisplayFromExpression(calc.expression);
}

function clearEntryScientific() {
  const calc = state.scientific;
  calc.display = '0';
  calc.result = null;
  calc.expression = '';
  calc.error = false;
  calc.isExponentialFormat = false;
  clearScientificReplay(calc);
  calc.justEvaluated = false;
}

function appendScientificDecimal() {
  const calc = state.scientific;
  if (calc.justEvaluated) {
    calc.expression = '';
    clearScientificReplay(calc);
    calc.justEvaluated = false;
  }
  const token = lastScientificToken(calc.expression);
  if (token.includes('.')) {
    return;
  }
  if (needsImplicitMultiplyBeforeScientificNumericToken(calc.expression)) {
    calc.expression += ' * ';
  }
  calc.expression += /\d$/.test(calc.expression) ? '.' : '0.';
  calc.display = scientificDisplayFromExpression(calc.expression);
}

function appendScientificOperator(operator) {
  const calc = state.scientific;
  const trimmed = calc.justEvaluated
    ? scientificOperandText(getScientificDisplayNumber())
    : calc.expression.trim();
  const expectsOperand = !trimmed || /(?:[+*/^(]|\b(?:mod|root|logbase))$/.test(trimmed) || calc.expression.endsWith(' - ');
  if (expectsOperand && operator === '-') {
    calc.expression = trimmed ? `${trimmed} -` : '-';
    calc.display = '-';
    calc.justEvaluated = false;
    clearScientificReplay(calc);
    return;
  }
  if (expectsOperand || trimmed.endsWith('-')) {
    return;
  }
  calc.justEvaluated = false;
  clearScientificReplay(calc);
  calc.expression = `${trimmed} ${operator} `;
}

function appendScientificParen(paren) {
  const calc = state.scientific;
  if (calc.justEvaluated && paren === '(') {
    calc.expression = '';
    clearScientificReplay(calc);
    calc.justEvaluated = false;
  }
  if (paren === '(') {
    if (needsImplicitMultiply(calc.expression)) {
      calc.expression += ' * ';
    }
    calc.expression += '(';
  } else if (canCloseScientificParen(calc.expression)) {
    calc.expression += ')';
  }
}

function appendScientificConstant(name) {
  const calc = state.scientific;
  if (calc.justEvaluated) {
    calc.expression = '';
    clearScientificReplay(calc);
    calc.justEvaluated = false;
  }
  if (needsImplicitMultiply(calc.expression)) {
    calc.expression += ' * ';
  }
  calc.expression += name;
  calc.display = name === 'pi' ? formatNumber(Math.PI) : formatNumber(Math.E);
}

function applyScientificUnary(action) {
  const calc = state.scientific;
  const expression = calc.justEvaluated ? '' : calc.expression.trimEnd();
  const operand = getTrailingScientificOperand(expression);
  if (expression && !operand && action !== 'rand') {
    return;
  }
  const prefix = expression.slice(0, expression.length - operand.length);
  clearScientificReplay(calc);
  let current;
  let result;
  try {
    current = operand
      ? evaluateScientificExpression(operand, { angle: calc.angle })
      : getScientificDisplayNumber();
    result = validateScientificResult(scientificUnary(action, current, calc.angle));
  } catch (error) {
    calc.display = localizeRuntimeErrorMessage(error.message);
    calc.error = true;
    return;
  }
  track('unary', { action, operand: current });
  calc.display = formatScientificDisplay(result);
  if (prefix) {
    calc.expression = `${prefix.trimEnd()} ${scientificOperandText(result)}`;
    return;
  }
  calc.expression = unaryExpressionLabel(action, current);
  calc.result = result;
  calc.justEvaluated = true;
  pushHistory(calc.expression, calc.display, 'scientific');
}

function scientificOperandText(value) {
  return value < 0 ? `(${value})` : String(value);
}

function getTrailingScientificOperand(expression) {
  if (!expression.endsWith(')')) {
    return lastScientificToken(expression);
  }

  let depth = 0;
  for (let index = expression.length - 1; index >= 0; index -= 1) {
    if (expression[index] === ')') depth += 1;
    if (expression[index] === '(') depth -= 1;
    if (depth === 0) return expression.slice(index);
  }
  return '';
}

function scientificBackspace() {
  const calc = state.scientific;
  if (calc.justEvaluated) {
    calc.expression = '';
    calc.display = '0';
    clearScientificReplay(calc);
    calc.justEvaluated = false;
    return;
  }
  calc.expression = calc.expression.trimEnd();
  if (calc.expression.endsWith('mod')) {
    calc.expression = calc.expression.slice(0, -3);
  } else {
    calc.expression = calc.expression.slice(0, -1);
  }
  calc.expression = calc.expression.replace(/\s+$/, '');
  calc.display = scientificDisplayFromExpression(calc.expression) || '0';
}

function evaluateScientificEquals() {
  const calc = state.scientific;
  if (calc.justEvaluated) {
    if (!state.settings.repeatEquals || !calc.lastOperator || calc.lastOperand == null) {
      return;
    }
    const left = getScientificDisplayNumber();

    try {
      const result = validateScientificResult(computeScientificBinary(left, calc.lastOperand, calc.lastOperator));
      const expression = `${formatScientificDisplay(left)} ${operatorLabel(calc.lastOperator)} ${formatScientificDisplay(calc.lastOperand)}`;
      calc.display = formatScientificDisplay(result);
      calc.result = result;
      calc.expression = expression;
      calc.justEvaluated = true;
      pushHistory(expression, calc.display, 'scientific');
    } catch (error) {
      calc.display = localizeRuntimeErrorMessage(error.message);
      calc.error = true;
      calc.justEvaluated = false;
    }
    return;
  }

  const expression = calc.expression.trim() || calc.display;
  try {
    clearScientificReplay(calc);
    const result = evaluateScientificExpression(expression, {
      angle: calc.angle,
      recordOperation(operator, operand) {
        calc.lastOperator = operator;
        calc.lastOperand = operand;
      }
    });
    calc.display = formatScientificDisplay(result);
    calc.result = result;
    calc.expression = expression;
    calc.justEvaluated = true;
    pushHistory(expression, calc.display, 'scientific');
  } catch (error) {
    clearScientificReplay(calc);
    calc.display = localizeRuntimeErrorMessage(error.message);
    calc.error = true;
  }
}

function clearScientificReplay(calc) {
  calc.lastOperand = null;
  calc.lastOperator = null;
}

function handleProgrammerAction(action, value) {
  const calc = state.programmer;
  if (action === 'clear-all') {
    state.programmer = createProgrammerState(calc);
    return;
  }
  if (action === 'set-base') {
    setProgrammerBase(value);
    return;
  }
  if (action === 'set-word-size') {
    setProgrammerWordSize(value);
    return;
  }
  if (action === 'toggle-bit-panel') {
    calc.isBitFlipChecked = !calc.isBitFlipChecked;
    return;
  }
  if (action === 'set-programmer-view') {
    calc.isBitFlipChecked = value === 'bitflip';
    return;
  }
  if (action === 'cycle-word-size') {
    cycleProgrammerWordSize();
    return;
  }
  if (action === 'flip-bit') {
    flipProgrammerBit(Number(value));
    return;
  }
  if (calc.error && !['clear-all', 'clear-entry'].includes(action)) {
    state.programmer = createProgrammerState(calc);
  }
  switch (action) {
    case 'digit':
      inputProgrammerDigit(value);
      break;
    case 'operator':
      queueProgrammerOperator(value);
      break;
    case 'programmer-unary':
      applyProgrammerUnary(value);
      break;
    case 'negate':
      negateProgrammer();
      break;
    case 'backspace':
      backspaceProgrammer();
      break;
    case 'clear-entry':
      clearEntryProgrammer();
      break;
    case 'equals':
      evaluateProgrammerEquals();
      break;
    default:
      break;
  }
}

function clearEntryProgrammer() {
  const calc = state.programmer;
  calc.display = '0';
  calc.error = false;
  calc.waitingForOperand = false;
  calc.justEvaluated = false;
  clearProgrammerReplay(calc);
  if (!calc.operator) {
    calc.expression = '';
  }
}

function inputProgrammerDigit(digit) {
  const calc = state.programmer;
  if (!isProgrammerDigitAllowed(digit, calc.base)) {
    return;
  }
  if (calc.waitingForOperand || calc.justEvaluated) {
    if (calc.justEvaluated && !calc.operator) {
      clearProgrammerReplay(calc);
    }
    calc.display = normalizeProgrammerDisplay(digit);
    calc.waitingForOperand = false;
    calc.justEvaluated = false;
    return;
  }
  calc.display = normalizeProgrammerDisplay(calc.display === '0' ? digit : `${calc.display}${digit}`);
}

function queueProgrammerOperator(operator) {
  const calc = state.programmer;
  const inputValue = getProgrammerCurrentValue();
  if (calc.operator && !calc.waitingForOperand) {
    const result = computeProgrammerBinary(calc.accumulator ?? 0n, inputValue, calc.operator);
    if (result == null) {
      return;
    }
    calc.accumulator = normalizeProgrammerValue(result);
    calc.display = formatBigInt(calc.accumulator, calc.base);
  } else {
    calc.accumulator = inputValue;
  }
  calc.operator = operator;
  calc.expression = `${formatBigInt(calc.accumulator, calc.base)} ${operatorLabel(operator)}`;
  clearProgrammerReplay(calc);
  calc.waitingForOperand = true;
  calc.justEvaluated = false;
}

function applyProgrammerUnary(action) {
  if (action !== 'not') {
    return;
  }
  const calc = state.programmer;
  clearProgrammerReplay(calc);
  const value = getProgrammerCurrentValue();
  calc.expression = `NOT ${formatBigInt(value, calc.base)}`;
  calc.display = pushProgrammerHistory(calc.expression, ~value);
  calc.waitingForOperand = false;
  calc.justEvaluated = true;
}

function negateProgrammer() {
  const calc = state.programmer;
  if (calc.justEvaluated && !calc.operator) {
    clearProgrammerReplay(calc);
  }
  const value = getProgrammerCurrentValue();
  calc.display = formatBigInt(normalizeProgrammerValue(-value), calc.base);
}

function backspaceProgrammer() {
  const calc = state.programmer;
  if (calc.waitingForOperand || calc.justEvaluated) {
    return;
  }
  calc.display = calc.display.length > 1 ? calc.display.slice(0, -1) : '0';
  if (calc.display === '-') {
    calc.display = '0';
  }
}

function evaluateProgrammerEquals() {
  const calc = state.programmer;
  if (!calc.operator || calc.accumulator == null) {
    if (!state.settings.repeatEquals || !calc.justEvaluated || !calc.lastOperator || calc.lastOperand == null) {
      return;
    }

    const left = getProgrammerCurrentValue();
    const result = computeProgrammerBinary(left, calc.lastOperand, calc.lastOperator);
    if (result == null) {
      return;
    }

    const expression = `${formatBigInt(left, calc.base)} ${operatorLabel(calc.lastOperator)} ${formatBigInt(calc.lastOperand, calc.base)} =`;
    calc.display = pushProgrammerHistory(expression, result);
    calc.expression = expression;
    calc.accumulator = normalizeProgrammerValue(result);
    calc.waitingForOperand = true;
    calc.justEvaluated = true;
    return;
  }
  const right = getProgrammerCurrentValue();
  const result = computeProgrammerBinary(calc.accumulator, right, calc.operator);
  if (result == null) {
    return;
  }
  const expression = `${formatBigInt(calc.accumulator, calc.base)} ${operatorLabel(calc.operator)} ${formatBigInt(right, calc.base)} =`;
  calc.display = pushProgrammerHistory(expression, result);
  calc.expression = expression;
  calc.accumulator = normalizeProgrammerValue(result);
  calc.lastOperand = right;
  calc.lastOperator = calc.operator;
  calc.operator = null;
  calc.waitingForOperand = true;
  calc.justEvaluated = true;
}

function clearProgrammerReplay(calc) {
  calc.lastOperand = null;
  calc.lastOperator = null;
}

function pushProgrammerHistory(expression, result) {
  const value = normalizeProgrammerValue(result);
  const display = formatBigInt(value, state.programmer.base);
  pushHistory(expression, display, 'programmer', { programmerValue: value.toString() });
  return display;
}

function computeProgrammerBinary(left, right, operator) {
  try {
    switch (operator) {
      case '+': return left + right;
      case '-': return left - right;
      case '*': return left * right;
      case '/':
        if (right === 0n) {
          setProgrammerError(cannotDivideByZeroMessage());
          return null;
        }
        return left / right;
      case 'mod':
        if (right === 0n) {
          setProgrammerError(cannotModuloByZeroMessage());
          return null;
        }
        return left % right;
      case 'and': return left & right;
      case 'or': return left | right;
      case 'xor': return left ^ right;
      case 'nand': return ~(left & right);
      case 'nor': return ~(left | right);
      case 'lsh': return left << limitProgrammerShift(right);
      case 'rsh': return left >> limitProgrammerShift(right);
      default: return right;
    }
  } catch {
    setProgrammerError(invalidProgrammerOperationMessage());
    return null;
  }
}

function limitProgrammerShift(shift) {
  const bits = BigInt(getProgrammerWordSizeBits());
  if (shift > bits) return bits;
  if (shift < -bits) return -bits;
  return shift;
}

function setProgrammerBase(base) {
  const value = getProgrammerCurrentValue();
  state.programmer.base = base;
  state.programmer.display = formatBigInt(value, base);
}

function setProgrammerWordSize(wordSize) {
  const value = getProgrammerCurrentValue();
  state.programmer.wordSize = wordSize;
  state.programmer.display = formatBigInt(normalizeProgrammerValue(value), state.programmer.base);
  if (state.programmer.accumulator != null) {
    state.programmer.accumulator = normalizeProgrammerValue(state.programmer.accumulator);
  }
  if (state.programmer.lastOperand != null) {
    state.programmer.lastOperand = normalizeProgrammerValue(state.programmer.lastOperand);
  }
}

function cycleProgrammerWordSize() {
  const order = ['QWORD', 'DWORD', 'WORD', 'BYTE'];
  const currentIndex = order.indexOf(state.programmer.wordSize);
  const nextWordSize = order[(currentIndex + 1) % order.length];
  setProgrammerWordSize(nextWordSize);
}

function flipProgrammerBit(index) {
  if (!Number.isInteger(index) || index < 0 || index >= getProgrammerWordSizeBits()) {
    return;
  }
  const unsignedValue = toUnsignedProgrammerValue(getProgrammerCurrentValue());
  const toggled = unsignedValue ^ (1n << BigInt(index));
  state.programmer.display = formatBigInt(normalizeProgrammerValue(toggled), state.programmer.base);
  state.programmer.justEvaluated = false;
  state.programmer.waitingForOperand = false;
}

function setProgrammerError(message) {
  state.programmer.display = message;
  state.programmer.error = true;
  state.programmer.accumulator = null;
  state.programmer.operator = null;
  clearProgrammerReplay(state.programmer);
}

export function handleMemoryOperation(operation) {
  const current = getCurrentDisplayNumericValue();
  const memory = [...getMemoryCollection()];
  if (current == null) {
    return;
  }
  if (operation === 'ms') track('stores');
  if (operation === 'mc') {
    if (memory.length) track('hit', 73);
    replaceMemoryCollection([]);
  } else if (operation === 'mr') {
    recallMemory(0);
    return;
  } else if (operation === 'ms') {
    memory.unshift({ value: formatStoredMemoryValue(current) });
  } else if (operation === 'm+' || operation === 'm-') {
    if (state.mode === 'programmer') {
      const existing = parseBigIntFlexible(memory[0]?.value || '0');
      const next = operation === 'm+' ? existing + current : existing - current;
      memory[0] = { value: formatStoredMemoryValue(next) };
    } else {
      const existing = parseDisplayNumber(memory[0]?.value || '0');
      const next = operation === 'm+' ? existing + Number(current) : existing - Number(current);
      memory[0] = { value: formatNumber(next) };
    }
  }
  replaceMemoryCollection(memory);
  persistCollections();
}

export function recallMemory(index) {
  const item = getMemoryCollection()[index];
  if (item) track('hit', 79);
  if (!item) {
    return;
  }
  if (state.mode === 'programmer') {
    const calc = state.programmer;
    const value = parseBigIntFlexible(item.value);
    calc.display = formatBigInt(normalizeProgrammerValue(value), calc.base);
    calc.waitingForOperand = false;
    calc.justEvaluated = true;
    calc.error = false;
    clearProgrammerReplay(calc);
  } else if (state.mode === 'scientific') {
    const calc = state.scientific;
    const value = parseDisplayNumber(item.value);
    const expression = calc.justEvaluated ? '' : calc.expression.trimEnd();
    const operand = getTrailingScientificOperand(expression);
    const prefix = expression.slice(0, expression.length - operand.length).trimEnd();
    const operandText = scientificOperandText(value);
    calc.display = formatScientificDisplay(value, item.value);
    calc.result = value;
    calc.expression = prefix ? `${prefix} ${operandText}` : operandText;
    calc.justEvaluated = !prefix;
    calc.error = false;
    clearScientificReplay(calc);
  } else {
    const calc = state.standard;
    if (!calc.operator) resetStandardReplay(calc);
    calc.display = item.value;
    calc.waitingForOperand = false;
    calc.justEvaluated = true;
    calc.error = false;
    calc.lastOperand = null;
    calc.lastOperator = null;
    clearStandardPendingPercent(calc);
  }
}

export function updateMemoryItem(index, operation) {
  const current = getCurrentDisplayNumericValue();
  const memory = [...getMemoryCollection()];
  const item = memory[index];

  if (!item) {
    return;
  }

  if (operation === 'clear') {
    memory.splice(index, 1);
    replaceMemoryCollection(memory);
    persistCollections();
    return;
  }

  if (current == null) {
    return;
  }

  if (state.mode === 'programmer') {
    const existing = parseBigIntFlexible(item.value || '0');
    const next = operation === 'add' ? existing + current : existing - current;
    memory[index] = { value: formatStoredMemoryValue(next) };
  } else {
    const existing = parseDisplayNumber(item.value || '0');
    const next = operation === 'add' ? existing + Number(current) : existing - Number(current);
    memory[index] = { value: formatNumber(next) };
  }

  replaceMemoryCollection(memory);
  persistCollections();
}

export function recallHistory(index) {
  const entry = getHistoryCollection()[index];
  if (entry) track('hit', 78);
  if (!entry) {
    return;
  }
  if (isConverterMode(state.mode)) {
    if (!entry.converterState) {
      return;
    }

    state.converter = {
      ...state.converter,
      ...entry.converterState,
      openConverterMenu: null,
      converterKeyboardField: entry.converterState.lastEdited || 'from'
    };
    syncConverterValues(entry.converterState.lastEdited || 'from');
  } else if (state.mode === 'date') {
    if (!entry.dateState) {
      return;
    }

    state.date = {
      ...state.date,
      ...entry.dateState,
      openModeMenu: false,
      openPicker: null,
      pickerMonth: getDateHistoryAnchorMonth(entry.dateState)
    };
    computeDateResults();
  } else if (state.mode === 'programmer') {
    const calc = createProgrammerState(state.programmer);
    let value;
    try {
      // Older entries only stored the displayed digits. Letters identify hexadecimal;
      // otherwise interpret the digits in the current base.
      const legacyBase = /[a-f]/i.test(entry.result) ? 'HEX' : calc.base;
      value = entry.programmerValue != null
        ? BigInt(entry.programmerValue)
        : parseBigIntFromBase(entry.result, legacyBase);
    } catch {
      return;
    }
    calc.display = formatBigInt(normalizeProgrammerValue(value), calc.base);
    calc.expression = entry.expression;
    calc.justEvaluated = true;
    state.programmer = calc;
  } else if (state.mode === 'scientific') {
    const calc = state.scientific;
    calc.expression = entry.expression;
    calc.result = parseDisplayNumber(entry.result);
    calc.display = formatScientificDisplay(calc.result, entry.result);
    calc.justEvaluated = true;
    calc.error = false;
    clearScientificReplay(calc);
  } else {
    state.standard = {
      ...createStandardState(),
      display: entry.result,
      expression: entry.expression,
      justEvaluated: true
    };
  }
}

export function commitDateHistory() {
  const { expression, result } = getDateHistoryEntry();
  if (!result) {
    return;
  }

  pushHistory(expression, result, 'date', {
    dateState: {
      mode: state.date.mode,
      from: state.date.from,
      to: state.date.to,
      baseDate: state.date.baseDate,
      operation: state.date.operation,
      years: state.date.years,
      months: state.date.months,
      days: state.date.days
    }
  });
}

export function commitConverterHistory() {
  if (!isConverterMode(state.mode)) {
    return;
  }

  const entry = getConverterHistoryEntry();
  if (!entry) {
    return;
  }

  pushHistory(entry.expression, entry.result, state.mode, {
    converterState: {
      category: state.converter.category,
      fromUnit: state.converter.fromUnit,
      toUnit: state.converter.toUnit,
      fromValue: state.converter.fromValue,
      toValue: state.converter.toValue,
      lastEdited: state.converter.lastEdited,
      includeCryptocurrencies: Boolean(state.converter.includeCryptocurrencies)
    }
  });
}

function pushHistory(expression, result, mode, extra = {}) {
  if (mode === 'date') track('date', state.date);
  else if (isConverterMode(mode)) track('convert', { ...extra.converterState, theme: state.settings.theme });
  else track('result', { expression, result: extra.programmerValue ?? result, mode, base: state.programmer.base });

  const history = getHistoryCollection(mode);
  const nextEntry = {
    expression,
    result,
    mode,
    modeLabel: getModeMeta(mode)?.label ?? mode,
    ...extra
  };

  if (history[0]?.expression === nextEntry.expression
      && history[0]?.result === nextEntry.result
      && history[0]?.programmerValue === nextEntry.programmerValue) {
    return;
  }

  replaceHistoryCollection([
    nextEntry,
    ...history
  ], mode);
  persistCollections();
}

function getCurrentDisplayNumericValue() {
  if (state.mode === 'programmer') {
    return state.programmer.error ? null : getProgrammerCurrentValue();
  }
  if (state[state.mode]?.error) {
    return null;
  }
  const parsed = state.mode === 'scientific' ? getScientificDisplayNumber() : getStandardDisplayNumber();
  return Number.isFinite(parsed) ? parsed : null;
}

function formatStoredMemoryValue(value) {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  return formatNumber(Number(value));
}

export function isCalculatorMode(mode) {
  return ['standard', 'scientific', 'programmer'].includes(mode);
}

function normalizePastedDecimal(text) {
  const trimmed = String(text || '').trim().replace(/\s+/g, '');
  if (!trimmed || !/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) {
    return null;
  }

  const normalized = trimmed.replace(',', '.');
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) {
    return null;
  }

  return normalized;
}

function normalizePastedProgrammerValue(text) {
  const trimmed = String(text || '').trim().replace(/\s+/g, '').toUpperCase();
  if (!trimmed) {
    return null;
  }

  const sign = trimmed.startsWith('-') ? '-' : '';
  const digits = sign ? trimmed.slice(1) : trimmed;
  if (!digits) {
    return null;
  }

  const patterns = {
    BIN: /^[01]+$/,
    OCT: /^[0-7]+$/,
    DEC: /^\d+$/,
    HEX: /^[0-9A-F]+$/
  };
  const validator = patterns[state.programmer.base] ?? patterns.DEC;
  return validator.test(digits) ? `${sign}${digits}` : null;
}

export function applyCalculatorValue(text) {
  if (!isCalculatorMode(state.mode)) {
    return false;
  }

  if (state.mode === 'programmer') {
    const normalized = normalizePastedProgrammerValue(text);
    if (!normalized) {
      return false;
    }
    state.programmer = createProgrammerState(state.programmer);
    state.programmer.display = normalized;
    state.programmer.display = formatBigInt(getProgrammerCurrentValue(), state.programmer.base);
    return true;
  }

  const normalized = normalizePastedDecimal(text);
  if (!normalized) {
    return false;
  }

  if (state.mode === 'scientific') {
    state.scientific = createScientificState(state.scientific);
    state.scientific.display = normalized;
    state.scientific.expression = normalized;
    state.scientific.justEvaluated = true;
    return true;
  }

  state.standard = createStandardState();
  state.standard.display = normalized;
  return true;
}

export function supportsHistoryPanelMode(mode) {
  return ['standard', 'scientific', 'programmer', 'date'].includes(mode) || isConverterMode(mode);
}

export function supportsMemoryPanelMode(mode) {
  return ['standard', 'scientific', 'programmer'].includes(mode);
}

export function isSidePanelVisible() {
  return supportsHistoryPanelMode(state.mode) && (shouldAutoShowSidePanel() || state.historyOpen);
}

function shouldAutoShowSidePanel() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  return width >= 980 || (width >= 900 && height <= 560);
}

function getConverterHistoryEntry() {
  const { fromValue, toValue, fromUnit, toUnit, category } = state.converter;
  if (!fromUnit || !toUnit) {
    return null;
  }

  const normalizedFromValue = String(fromValue ?? '').trim();
  const normalizedToValue = String(toValue ?? '').trim();
  if (!normalizedFromValue || !normalizedToValue || normalizedFromValue === invalidInputMessage() || normalizedToValue === invalidInputMessage()) {
    return null;
  }

  const fromLabel = getConverterHistoryUnitLabel(category, fromUnit);
  const toLabel = getConverterHistoryUnitLabel(category, toUnit);

  return {
    expression: `${formatConverterHistoryValue(normalizedFromValue)} ${fromLabel}`,
    result: `${formatConverterHistoryValue(normalizedToValue)} ${toLabel}`
  };
}

function getConverterHistoryUnitLabel(category, unitName) {
  if (category === 'Currency') {
    return CURRENCY_DETAILS[unitName]?.code ?? unitName;
  }

  return getUnitLabel(unitName);
}

function formatConverterHistoryValue(value) {
  const numeric = Number(String(value).replace(/,/g, '.'));
  if (!Number.isFinite(numeric)) {
    return String(value);
  }

  return formatNumber(numeric).replace(/\./g, ',');
}

function operatorLabel(operator) {
  return {
    '+': '+',
    '-': '−',
    '*': '×',
    '/': '÷',
    '^': '^',
    mod: 'mod',
    and: 'AND',
    or: 'OR',
    xor: 'XOR',
    nand: 'NAND',
    nor: 'NOR',
    lsh: '<<',
    rsh: '>>'
  }[operator] ?? operator;
}

function parseDisplayNumber(value) {
  return Number(String(value).replace(/[,\s]/g, ''));
}

function getScientificDisplayNumber() {
  const calc = state.scientific;
  return calc.justEvaluated && calc.result != null ? calc.result : parseDisplayNumber(calc.display);
}

function scientificUnary(action, value, angle) {
  const radians = angleToRadians(value, angle);
  switch (action) {
    case 'square': return value ** 2;
    case 'cube': return value ** 3;
    case 'pow2': return 2 ** value;
    case 'powe': return Math.exp(value);
    case 'pow10': return 10 ** value;
    case 'abs': return Math.abs(value);
    case 'floor': return Math.floor(value);
    case 'ceil': return Math.ceil(value);
    case 'degrees': return dmsToDegrees(value);
    case 'dms': return degreesToDms(value);
    case 'sqrt':
      if (value < 0) throw new Error('Invalid input');
      return Math.sqrt(value);
    case 'cbrt': return Math.cbrt(value);
    case 'factorial':
      if (value < 0 || !Number.isInteger(value)) throw new Error('Invalid input');
      return factorial(value);
    case 'sin': return Math.sin(radians);
    case 'cos': return Math.cos(radians);
    case 'tan': return Math.tan(radians);
    case 'sec': return reciprocalOf(Math.cos(radians));
    case 'csc': return reciprocalOf(Math.sin(radians));
    case 'cot': return reciprocalOf(Math.tan(radians));
    case 'asin': return radiansToAngle(Math.asin(clampUnitInterval(value)), angle);
    case 'acos': return radiansToAngle(Math.acos(clampUnitInterval(value)), angle);
    case 'atan': return radiansToAngle(Math.atan(value), angle);
    case 'asec':
      if (Math.abs(value) < 1) throw new Error('Invalid input');
      return radiansToAngle(Math.acos(1 / value), angle);
    case 'acsc':
      if (Math.abs(value) < 1) throw new Error('Invalid input');
      return radiansToAngle(Math.asin(1 / value), angle);
    case 'acot':
      return radiansToAngle(value === 0 ? Math.PI / 2 : Math.atan(1 / value), angle);
    case 'sinh': return Math.sinh(value);
    case 'cosh': return Math.cosh(value);
    case 'tanh': return Math.tanh(value);
    case 'sech': return reciprocalOf(Math.cosh(value));
    case 'csch': return reciprocalOf(Math.sinh(value));
    case 'coth': return reciprocalOf(Math.tanh(value));
    case 'asinh': return Math.asinh(value);
    case 'acosh':
      if (value < 1) throw new Error('Invalid input');
      return Math.acosh(value);
    case 'atanh':
      if (value <= -1 || value >= 1) throw new Error('Invalid input');
      return Math.atanh(value);
    case 'asech':
      if (value <= 0 || value > 1) throw new Error('Invalid input');
      return Math.acosh(1 / value);
    case 'acsch':
      if (value === 0) throw new Error('Invalid input');
      return Math.asinh(1 / value);
    case 'acoth':
      if (Math.abs(value) <= 1) throw new Error('Invalid input');
      return Math.atanh(1 / value);
    case 'ln':
      if (value <= 0) throw new Error('Invalid input');
      return Math.log(value);
    case 'log':
      if (value <= 0) throw new Error('Invalid input');
      return Math.log10(value);
    case 'exp': return Math.exp(value);
    case 'rand': return Math.random();
    case 'reciprocal':
      if (value === 0) throw new Error('Cannot divide by zero');
      return 1 / value;
    case 'negate': return -value;
    default: return value;
  }
}

function unaryExpressionLabel(action, value) {
  const formatted = formatNumber(value);
  return {
    square: `sqr(${formatted})`,
    cube: `cube(${formatted})`,
    pow2: `2^(${formatted})`,
    powe: `e^(${formatted})`,
    pow10: `10^(${formatted})`,
    abs: `abs(${formatted})`,
    floor: `floor(${formatted})`,
    ceil: `ceil(${formatted})`,
    degrees: `deg(${formatted})`,
    dms: `dms(${formatted})`,
    sqrt: `√(${formatted})`,
    cbrt: `∛(${formatted})`,
    factorial: `fact(${formatted})`,
    sin: `sin(${formatted})`,
    cos: `cos(${formatted})`,
    tan: `tan(${formatted})`,
    sec: `sec(${formatted})`,
    csc: `csc(${formatted})`,
    cot: `cot(${formatted})`,
    asin: `sin⁻¹(${formatted})`,
    acos: `cos⁻¹(${formatted})`,
    atan: `tan⁻¹(${formatted})`,
    asec: `sec⁻¹(${formatted})`,
    acsc: `csc⁻¹(${formatted})`,
    acot: `cot⁻¹(${formatted})`,
    sinh: `sinh(${formatted})`,
    cosh: `cosh(${formatted})`,
    tanh: `tanh(${formatted})`,
    sech: `sech(${formatted})`,
    csch: `csch(${formatted})`,
    coth: `coth(${formatted})`,
    asinh: `sinh⁻¹(${formatted})`,
    acosh: `cosh⁻¹(${formatted})`,
    atanh: `tanh⁻¹(${formatted})`,
    asech: `sech⁻¹(${formatted})`,
    acsch: `csch⁻¹(${formatted})`,
    acoth: `coth⁻¹(${formatted})`,
    ln: `ln(${formatted})`,
    log: `log(${formatted})`,
    exp: `exp(${formatted})`,
    rand: 'rand()',
    reciprocal: `1/(${formatted})`,
    negate: `negate(${formatted})`
  }[action] ?? formatted;
}

function scientificDisplayFromExpression(expression) {
  const token = lastScientificToken(expression);
  if (!token) {
    return '0';
  }
  if (token === 'pi') return formatScientificDisplay(Math.PI);
  if (token === 'e') return formatScientificDisplay(Math.E);
  return token;
}

function lastScientificToken(expression) {
  const matches = expression.match(/(pi|e|-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)$/i);
  return matches?.[0] ?? '';
}

function needsImplicitMultiplyBeforeScientificNumericToken(expression) {
  const trimmed = expression.trim();
  return !!trimmed && /(?:\)|pi|e)$/.test(trimmed);
}

function needsImplicitMultiply(expression) {
  const trimmed = expression.trim();
  return !!trimmed && /([\d)e]|pi)$/.test(trimmed);
}

function canCloseScientificParen(expression) {
  const opens = (expression.match(/\(/g) || []).length;
  const closes = (expression.match(/\)/g) || []).length;
  return opens > closes && !/[+\-*/^(\s]$/.test(expression.trim());
}

function computeScientificBinary(left, right, operator) {
  switch (operator) {
    case '+': return left + right;
    case '-': return left - right;
    case '*': return left * right;
    case '/':
      if (right === 0) {
        throw new Error('Cannot divide by zero');
      }
      return left / right;
    case '^': return left ** right;
    case 'root': return nthRoot(right, left);
    case 'logbase': return logBase(left, right);
    case 'mod':
      if (right === 0) {
        throw new Error('Cannot divide by zero');
      }
      return left % right;
    default: return right;
  }
}

function validateScientificResult(value) {
  if (Number.isNaN(value)) {
    throw new Error('Invalid input');
  }
  if (!Number.isFinite(value)) {
    throw new Error('Overflow');
  }
  return value;
}

function evaluateScientificExpression(expression, context = {}) {
  const tokens = tokenize(expression);
  let index = 0;

  function peek() {
    return tokens[index];
  }

  function consume(expected) {
    const token = tokens[index];
    if (expected && token?.value !== expected) {
      throw new Error('Invalid input');
    }
    index += 1;
    return token;
  }

  function parseExpression(recordOperation) {
    let value = parseTerm(recordOperation);
    while (peek() && ['+', '-'].includes(peek().value)) {
      const operator = consume().value;
      const right = parseTerm();
      value = computeScientificBinary(value, right, operator);
      recordOperation?.(operator, right);
    }
    return value;
  }

  function parseTerm(recordOperation) {
    let value = parseRoot(recordOperation);
    while (peek() && ['*', '/', 'mod'].includes(peek().value)) {
      const operator = consume().value;
      const right = parseRoot();
      value = computeScientificBinary(value, right, operator);
      recordOperation?.(operator, right);
    }
    return value;
  }

  function parseRoot(recordOperation) {
    let value = parseUnary(recordOperation);
    while (peek() && ['root', 'logbase'].includes(peek().value)) {
      const operator = consume().value;
      const right = parseUnary();
      value = computeScientificBinary(value, right, operator);
      recordOperation?.(operator, right);
    }
    return value;
  }

  function parseUnary(recordOperation) {
    if (peek()?.value === '+') {
      consume('+');
      return parseUnary();
    }
    if (peek()?.value === '-') {
      consume('-');
      return -parseUnary();
    }
    const value = parsePrimary();
    if (peek()?.value !== '^') {
      return value;
    }
    consume('^');
    const exponent = parseUnary();
    recordOperation?.('^', exponent);
    return computeScientificBinary(value, exponent, '^');
  }

  function parsePrimary() {
    const token = peek();
    if (!token) {
      throw new Error('Invalid input');
    }
    if (token.type === 'number') {
      consume();
      return Number(token.value);
    }
    if (token.type === 'identifier') {
      consume();
      if (token.value === 'pi') return Math.PI;
      if (token.value === 'e') return Math.E;
      if (token.value === 'x') return context.x ?? 0;
      if (peek()?.value === '(') {
        consume('(');
        const argument = parseExpression();
        consume(')');
        return scientificFunction(token.value, argument, context.angle || 'RAD');
      }
      throw new Error('Invalid input');
    }
    if (token.value === '(') {
      consume('(');
      const value = parseExpression();
      consume(')');
      return value;
    }
    throw new Error('Invalid input');
  }

  const result = parseExpression(context.recordOperation);
  if (index < tokens.length) {
    throw new Error('Invalid input');
  }
  return validateScientificResult(result);
}

function tokenize(expression) {
  const tokens = [];
  const normalized = expression.replace(/\s+/g, ' ').trim();
  const numberPattern = /(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/iy;
  let i = 0;
  while (i < normalized.length) {
    const char = normalized[i];
    if (char === ' ') {
      i += 1;
      continue;
    }
    if ('()+-*/^'.includes(char)) {
      tokens.push({ type: 'operator', value: char });
      i += 1;
      continue;
    }
    if (/\d|\./.test(char)) {
      numberPattern.lastIndex = i;
      const match = numberPattern.exec(normalized);
      if (!match || normalized[numberPattern.lastIndex] === '.') {
        throw new Error('Invalid input');
      }
      i = numberPattern.lastIndex;
      tokens.push({ type: 'number', value: match[0] });
      continue;
    }
    if (/[A-Za-z]/.test(char)) {
      let identifier = char;
      i += 1;
      while (i < normalized.length && /[A-Za-z]/.test(normalized[i])) {
        identifier += normalized[i];
        i += 1;
      }
      tokens.push({ type: 'identifier', value: identifier.toLowerCase() });
      continue;
    }
    throw new Error('Invalid input');
  }
  return withImplicitMultiplication(tokens);
}

const SCIENTIFIC_INFIX_IDENTIFIERS = new Set(['mod', 'root', 'logbase']);
const SCIENTIFIC_FUNCTION_IDENTIFIERS = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot',
  'asin', 'acos', 'atan', 'asec', 'acsc', 'acot',
  'sinh', 'cosh', 'tanh', 'sech', 'csch', 'coth',
  'asinh', 'acosh', 'atanh', 'asech', 'acsch', 'acoth',
  'dms', 'degrees', 'rand',
  'sqrt', 'abs', 'floor', 'ceil', 'log', 'ln', 'exp'
]);

function withImplicitMultiplication(tokens) {
  if (tokens.length < 2) {
    return tokens;
  }

  const expanded = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const current = tokens[index];
    const next = tokens[index + 1];
    expanded.push(current);

    if (!next || !shouldInsertImplicitMultiplication(current, next)) {
      continue;
    }

    expanded.push({ type: 'operator', value: '*' });
  }

  return expanded;
}

function shouldInsertImplicitMultiplication(left, right) {
  if (!tokenCanEndImplicitProduct(left) || !tokenCanStartImplicitProduct(right)) {
    return false;
  }

  return !(left.type === 'identifier'
    && SCIENTIFIC_FUNCTION_IDENTIFIERS.has(left.value)
    && right.value === '(');
}

function tokenCanEndImplicitProduct(token) {
  if (token.type === 'number' || token.value === ')') {
    return true;
  }

  return token.type === 'identifier'
    && !SCIENTIFIC_INFIX_IDENTIFIERS.has(token.value)
    && !SCIENTIFIC_FUNCTION_IDENTIFIERS.has(token.value);
}

function tokenCanStartImplicitProduct(token) {
  if (token.type === 'number' || token.value === '(') {
    return true;
  }

  return token.type === 'identifier' && !SCIENTIFIC_INFIX_IDENTIFIERS.has(token.value);
}

function scientificFunction(name, value, angle) {
  switch (name) {
    case 'sin':
    case 'cos':
    case 'tan':
    case 'sec':
    case 'csc':
    case 'cot':
    case 'asin':
    case 'acos':
    case 'atan':
    case 'asec':
    case 'acsc':
    case 'acot':
    case 'sinh':
    case 'cosh':
    case 'tanh':
    case 'sech':
    case 'csch':
    case 'coth':
    case 'asinh':
    case 'acosh':
    case 'atanh':
    case 'asech':
    case 'acsch':
    case 'acoth':
    case 'dms':
    case 'degrees':
    case 'rand':
      return scientificUnary(name, value, angle);
    case 'sqrt':
      if (value < 0) throw new Error('Invalid input');
      return Math.sqrt(value);
    case 'abs': return Math.abs(value);
    case 'floor': return Math.floor(value);
    case 'ceil': return Math.ceil(value);
    case 'log':
      if (value <= 0) throw new Error('Invalid input');
      return Math.log10(value);
    case 'ln':
      if (value <= 0) throw new Error('Invalid input');
      return Math.log(value);
    case 'exp': return Math.exp(value);
    default: throw new Error('Invalid input');
  }
}

function angleToRadians(value, angle) {
  if (angle === 'DEG') {
    return (value * Math.PI) / 180;
  }
  if (angle === 'GRAD') {
    return (value * Math.PI) / 200;
  }
  return value;
}

function radiansToAngle(value, angle) {
  if (angle === 'DEG') {
    return (value * 180) / Math.PI;
  }
  if (angle === 'GRAD') {
    return (value * 200) / Math.PI;
  }
  return value;
}

function reciprocalOf(value) {
  if (value === 0) {
    throw new Error('Cannot divide by zero');
  }
  return 1 / value;
}

function clampUnitInterval(value) {
  if (value < -1 || value > 1) {
    throw new Error('Invalid input');
  }
  return value;
}

function nthRoot(value, degree) {
  if (degree === 0) {
    throw new Error('Invalid input');
  }
  if (value < 0 && Math.abs(degree % 2) !== 1) {
    throw new Error('Invalid input');
  }
  return value < 0 ? -((-value) ** (1 / degree)) : value ** (1 / degree);
}

function logBase(base, value) {
  if (base <= 0 || base === 1 || value <= 0) {
    throw new Error('Invalid input');
  }
  return Math.log(value) / Math.log(base);
}

// Subtraction can move an exact minute or second one place below an
// integer (e.g. (2.3 - 2) * 100). Snap only if the input round-trips.
function scaledAngleFraction(absolute, degrees, scale) {
  const scaled = (absolute - degrees) * scale;
  const nearest = Math.round(scaled);
  return degrees + nearest / scale === absolute ? nearest : scaled;
}

function degreesToDms(value) {
  const sign = Math.sign(value) || 1;
  const absolute = Math.abs(value);
  const degrees = Math.trunc(absolute);
  const totalMinutes = scaledAngleFraction(absolute, degrees, 60);
  const minutes = Math.trunc(totalMinutes);
  const seconds = (totalMinutes - minutes) * 60;
  return sign * (degrees + minutes / 100 + seconds / 10000);
}

function dmsToDegrees(value) {
  const sign = Math.sign(value) || 1;
  const absolute = Math.abs(value);
  const degrees = Math.trunc(absolute);
  const block = scaledAngleFraction(absolute, degrees, 10000);
  const minutes = Math.trunc(block / 100);
  const seconds = block - minutes * 100;
  if (minutes >= 60 || seconds >= 60) {
    throw new Error('Invalid input');
  }
  return sign * (degrees + minutes / 60 + seconds / 3600);
}

function factorial(value) {
  if (value > 170) {
    return Infinity;
  }
  let result = 1;
  for (let i = 2; i <= value; i += 1) {
    result *= i;
  }
  return result;
}

export function isProgrammerDigitAllowed(digit, base) {
  const allowed = {
    BIN: ['0', '1'],
    OCT: ['0', '1', '2', '3', '4', '5', '6', '7'],
    DEC: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
    HEX: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'A', 'B', 'C', 'D', 'E', 'F']
  };
  return allowed[base].includes(digit.toUpperCase());
}

export function getProgrammerCurrentValue() {
  try {
    return normalizeProgrammerValue(parseBigIntFromBase(state.programmer.display, state.programmer.base));
  } catch {
    return 0n;
  }
}

function parseBigIntFromBase(display, base) {
  const bases = { BIN: 2, OCT: 8, DEC: 10, HEX: 16 };
  const radix = bases[base];
  const value = display.replace(/\s+/g, '').trim().toUpperCase();
  const sign = value.startsWith('-') ? -1n : 1n;
  const digits = value.replace(/^-/, '') || '0';
  let result = 0n;
  for (const digit of digits) {
    const parsed = parseInt(digit, radix);
    if (Number.isNaN(parsed)) {
      throw new Error('Invalid digit');
    }
    const numeric = BigInt(parsed);
    result = result * BigInt(radix) + numeric;
  }
  return result * sign;
}

function parseBigIntFlexible(value) {
  const trimmed = String(value).replace(/\s+/g, '').trim();
  if (/^-?\d+$/.test(trimmed)) {
    return BigInt(trimmed);
  }
  return BigInt(Math.trunc(Number(trimmed)) || 0);
}

export function formatBigInt(value, base) {
  const sign = value < 0n ? '-' : '';
  const radix = { BIN: 2, OCT: 8, DEC: 10, HEX: 16 }[base];
  const raw = (value < 0n ? -value : value).toString(radix);
  const normalized = base === 'HEX' ? raw.toUpperCase() : raw;
  const groupSize = { BIN: 4, OCT: 3, DEC: 3, HEX: 4 }[base] ?? 3;
  const grouped = normalized.replace(new RegExp(`\\B(?=(?:.{${groupSize}})+(?!.))`, 'g'), ' ');
  return `${sign}${grouped}`;
}

export function getProgrammerWordSizeBits() {
  return {
    QWORD: 64,
    DWORD: 32,
    WORD: 16,
    BYTE: 8
  }[state.programmer.wordSize] ?? 64;
}

export function getProgrammerBitColumns() {
  const bits = getProgrammerWordSizeBits();
  const columns = [];
  for (let bit = bits - 1; bit >= 0; bit -= 1) {
    columns.push(bit);
  }
  return columns;
}

export function getProgrammerBitValue(bit) {
  return Number((toUnsignedProgrammerValue(getProgrammerCurrentValue()) >> BigInt(bit)) & 1n);
}

function getProgrammerWordMask() {
  const bits = BigInt(getProgrammerWordSizeBits());
  return (1n << bits) - 1n;
}

function toUnsignedProgrammerValue(value) {
  return BigInt.asUintN(getProgrammerWordSizeBits(), value) & getProgrammerWordMask();
}

function normalizeProgrammerValue(value) {
  return BigInt.asIntN(getProgrammerWordSizeBits(), BigInt(value));
}

function normalizeProgrammerDisplay(display) {
  return formatBigInt(normalizeProgrammerValue(parseBigIntFromBase(display, state.programmer.base)), state.programmer.base);
}

function formatScientificDisplay(value, fallback = '0') {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  if (!state.scientific.isExponentialFormat) {
    return formatNumber(value);
  }
  return value.toExponential(12).replace(/\.?0+e/, 'e').toUpperCase();
}

function getDateParts(value) {
  return new Date(`${value}T00:00:00Z`);
}

export function computeDateResults() {
  if (state.date.mode === 'difference') {
    const from = getDateParts(state.date.from);
    const to = getDateParts(state.date.to);
    const start = from <= to ? from : to;
    const end = from <= to ? to : from;
    const totalDays = Math.round((end - start) / 86400000);
    const years = getDateDifferenceYears(start, end);
    const afterYears = addDateDuration(start, { years });
    const months = getDateDifferenceMonths(afterYears, end);
    const afterMonths = addDateDuration(afterYears, { months });
    const remainingDays = Math.round((end - afterMonths) / 86400000);
    const weeks = Math.floor(remainingDays / 7);
    const days = remainingDays % 7;
    const parts = [];
    if (years > 0) {
      parts.push(formatDateUnit(years, 'year'));
    }
    if (months > 0) {
      parts.push(formatDateUnit(months, 'month'));
    }
    if (weeks > 0) {
      parts.push(formatDateUnit(weeks, 'week'));
    }
    if (days > 0) {
      parts.push(formatDateUnit(days, 'day'));
    }
    state.date.result = {
      totalDays,
      summary: totalDays === 0 ? t('date.results.sameDates') : (parts.length ? parts.join(', ') : formatDateUnit(totalDays, 'day')),
      detail: totalDays === 0 || (years === 0 && months === 0 && weeks === 0) ? '' : formatDateUnit(totalDays, 'day')
    };
  } else {
    const base = getDateParts(state.date.baseDate);
    const offset = {
      years: Number(state.date.years || 0),
      months: Number(state.date.months || 0),
      days: Number(state.date.days || 0)
    };
    const result = state.date.operation === 'add'
      ? addDateDuration(base, offset)
      : subtractDateDuration(base, offset);
    state.date.result = {
      summary: formatLongDate(result)
    };
  }
}

function getDateDifferenceYears(start, end) {
  let years = end.getUTCFullYear() - start.getUTCFullYear();
  while (years > 0 && addDateDuration(start, { years }) > end) {
    years -= 1;
  }
  return years;
}

function getDateDifferenceMonths(start, end) {
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth());
  while (months > 0 && addDateDuration(start, { months }) > end) {
    months -= 1;
  }
  return months;
}

function addDateDuration(baseDate, { years = 0, months = 0, days = 0 }) {
  const result = new Date(baseDate);
  shiftDateMonths(result, years * 12);
  shiftDateMonths(result, months);
  if (days) {
    result.setUTCDate(result.getUTCDate() + days);
  }
  return result;
}

function subtractDateDuration(baseDate, { years = 0, months = 0, days = 0 }) {
  const result = new Date(baseDate);
  if (days) {
    result.setUTCDate(result.getUTCDate() - days);
  }
  shiftDateMonths(result, -months);
  shiftDateMonths(result, -years * 12);
  return result;
}

function shiftDateMonths(date, months) {
  if (!months) return;
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
}

function formatDateUnit(value, unit) {
  const pluralKey = value === 1 ? 'one' : 'other';
  return t(`date.duration.${unit}.${pluralKey}`, { count: value });
}

function getDateHistoryEntry() {
  if (state.date.mode === 'difference') {
    return {
      expression: t('date.history.differenceBetween', {
        from: formatHistoryDate(state.date.from),
        to: formatHistoryDate(state.date.to)
      }),
      result: state.date.result?.detail
        ? `${state.date.result.summary} (${state.date.result.detail})`
        : (state.date.result?.summary ?? '')
    };
  }

  const offsets = [
    formatDateDurationPart(state.date.years, 'year'),
    formatDateDurationPart(state.date.months, 'month'),
    formatDateDurationPart(state.date.days, 'day')
  ].filter(Boolean);

  return {
    expression: t(
      state.date.operation === 'subtract' ? 'date.history.subtractFrom' : 'date.history.addTo',
      {
        duration: offsets.length ? offsets.join(', ') : formatDateUnit(0, 'day'),
        date: formatHistoryDate(state.date.baseDate)
      }
    ),
    result: state.date.result?.summary ?? ''
  };
}

function formatHistoryDate(value) {
  return new Intl.DateTimeFormat(getCurrentLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(`${value}T00:00:00Z`));
}

function formatDateDurationPart(value, unit) {
  const numericValue = Number(value || 0);
  if (!numericValue) {
    return '';
  }

  return formatDateUnit(numericValue, unit);
}

function getDateHistoryAnchorMonth(dateState) {
  const anchor = dateState.mode === 'difference' ? dateState.from : dateState.baseDate;
  return anchor?.slice(0, 7) ?? state.date.pickerMonth;
}

function formatLongDate(value) {
  const formatter = new Intl.DateTimeFormat(getCurrentLocale(), {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });
  const parts = formatter.formatToParts(value);
  const weekday = parts.find((part) => part.type === 'weekday')?.value ?? '';
  const remainder = parts
    .filter((part) => part.type !== 'weekday' && part.type !== 'literal')
    .map((part) => part.value)
    .join(' ')
    .trim();
  return remainder ? `${weekday}, ${remainder}` : formatter.format(value);
}

export function getUnitsForCategory(category) {
  if (category === 'Currency') {
    return getCurrencyOptions({ includeCryptocurrencies: Boolean(state.converter.includeCryptocurrencies) }).map((currency) => {
      const unitsPerUsd = getCurrencyRate(currency.name);
      return {
        name: currency.name,
        symbol: currency.code,
        toBase: (value) => value / unitsPerUsd,
        fromBase: (value) => value * unitsPerUsd
      };
    });
  }

  return UNIT_CATEGORIES[category] || UNIT_CATEGORIES.Length;
}

function getCurrencyRate(name) {
  const activeRate = Number(state.converter.currencyRates?.[name]);
  if (Number.isFinite(activeRate) && activeRate > 0) {
    return activeRate;
  }

  const fallbackRate = Number(DEFAULT_CURRENCY_RATES[name]);
  return Number.isFinite(fallbackRate) && fallbackRate > 0 ? fallbackRate : 1;
}

export function resetConverterUnits(preserveExisting = false) {
  const units = getUnitsForCategory(state.converter.category);
  if (state.converter.category === 'Currency') {
    const availableNames = units.map((unit) => unit.name);
    const unitNames = new Set(units.map((unit) => unit.name));
    const { fromUnit, toUnit } = getDefaultCurrencyUnits();
    const defaultFromUnit = unitNames.has(fromUnit) ? fromUnit : (availableNames[0] || '');
    const defaultToSeed = unitNames.has(toUnit) ? toUnit : (availableNames[Math.min(1, availableNames.length - 1)] || defaultFromUnit);
    const fallbackToUnit = defaultToSeed === defaultFromUnit
      ? (availableNames.find((name) => name !== defaultFromUnit) || defaultFromUnit)
      : defaultToSeed;
    const nextFromUnit = preserveExisting && unitNames.has(state.converter.fromUnit)
      ? state.converter.fromUnit
      : defaultFromUnit;
    const preferredToUnit = preserveExisting && unitNames.has(state.converter.toUnit)
      ? state.converter.toUnit
      : fallbackToUnit;

    state.converter.fromUnit = nextFromUnit;
    state.converter.toUnit = preferredToUnit === nextFromUnit
      ? (availableNames.find((name) => name !== nextFromUnit) || preferredToUnit)
      : preferredToUnit;
  } else {
    state.converter.fromUnit = units[0].name;
    state.converter.toUnit = units[Math.min(1, units.length - 1)].name;
  }

  if (!preserveExisting) {
    state.converter.fromValue = state.converter.category === 'Currency' ? '0' : '1';
    state.converter.toValue = '';
    state.converter.lastEdited = 'from';
  }
}

export function syncConverterValues(source) {
  const units = getUnitsForCategory(state.converter.category);
  const from = units.find((item) => item.name === state.converter.fromUnit) || units[0];
  const to = units.find((item) => item.name === state.converter.toUnit) || units[1] || units[0];
  const normalizedSource = source === 'to' ? 'to' : 'from';
  const numeric = Number(normalizeConverterValue(normalizedSource === 'from' ? state.converter.fromValue : state.converter.toValue));
  if (!Number.isFinite(numeric)) {
    if (normalizedSource === 'from') {
      state.converter.toValue = invalidInputMessage();
    } else {
      state.converter.fromValue = invalidInputMessage();
    }
    return;
  }
  if (normalizedSource === 'from') {
    const baseValue = from.toBase(numeric);
    state.converter.toValue = formatNumber(to.fromBase(baseValue));
    return;
  }

  const baseValue = to.toBase(numeric);
  state.converter.fromValue = formatNumber(from.fromBase(baseValue));
}

export function setConverterActiveField(field) {
  if (field === 'from' || field === 'to') {
    state.converter.lastEdited = field;
  }
}

export function handleConverterKeypad(action, value = '') {
  const activeField = state.converter.lastEdited === 'to' ? 'to' : 'from';
  const key = activeField === 'from' ? 'fromValue' : 'toValue';
  const currentRaw = String(state.converter[key] || '0');
  const allowNegative = state.converter.category !== 'Currency';
  const current = currentRaw === invalidInputMessage() ? '0' : normalizeConverterValue(currentRaw, allowNegative);

  if (action === 'clear') {
    state.converter[key] = '0';
    syncConverterValues(activeField);
    return;
  }

  if (action === 'backspace') {
    const next = current.length > 1 ? current.slice(0, -1) : '0';
    state.converter[key] = normalizeConverterEntry(next, allowNegative);
    syncConverterValues(activeField);
    return;
  }

  if (action === 'digit') {
    const next = current === '0' ? value : `${current}${value}`;
    state.converter[key] = normalizeConverterEntry(next, allowNegative);
    syncConverterValues(activeField);
    return;
  }

  if (action === 'decimal') {
    if (current.includes('.')) {
      return;
    }
    state.converter[key] = normalizeConverterEntry(`${current}.`, allowNegative);
    syncConverterValues(activeField);
    return;
  }

  if (action === 'toggle-sign' && allowNegative) {
    if (Number(current) === 0) {
      state.converter[key] = '0';
    } else {
      state.converter[key] = current.startsWith('-') ? current.slice(1) : `-${current}`;
    }
    syncConverterValues(activeField);
  }
}

export function handleCurrencyKeypad(action, value = '') {
  handleConverterKeypad(action, value);
}

export function getConverterDisplayValue(field) {
  const raw = field === 'to' ? state.converter.toValue : state.converter.fromValue;
  if (raw === invalidInputMessage()) {
    return raw;
  }

  const numeric = Number(String(raw || ''));
  if (!Number.isFinite(numeric)) {
    return String(raw || '0').replace(/\./g, ',');
  }

  // Use central formatter to get grouping separators, then convert decimal point to comma for display
  const formatted = formatNumber(numeric);
  return String(formatted).replace(/\./g, ',');
}

function normalizeConverterEntry(value, allowNegative = state.converter.category !== 'Currency') {
  const normalized = normalizeConverterValue(value, allowNegative);
  if (normalized === '' || normalized === '-') {
    return '0';
  }
  return normalized;
}

function normalizeConverterValue(value, allowNegative = state.converter.category !== 'Currency') {
  return String(value || '')
    .replace(/,/g, '.')
    .replace(allowNegative ? /[^0-9.-]/g : /[^0-9.]/g, '')
    .replace(allowNegative ? /(?!^)-/g : /-/g, '')
    .replace(/(\..*)\./g, '$1');
}

export function selectGraphExpression(index) {
  if (state.graphing.expressions[index]) {
    state.graphing.activeExpressionIndex = index;
  }
}

function createGraphExpression(index) {
  const colors = ['#107c10', '#0063b1', '#e81123', '#8a8886'];
  return {
    color: colors[index % colors.length],
    value: '',
    plottedValue: '',
    error: false,
    visible: true,
    lineStyle: 'solid'
  };
}

function ensureTrailingGraphExpression() {
  if (!state.graphing.expressions.length) {
    state.graphing.expressions.push(createGraphExpression(0));
    state.graphing.activeExpressionIndex = 0;
    return;
  }

  const lastExpression = state.graphing.expressions[state.graphing.expressions.length - 1];
  if (lastExpression.plottedValue.trim()) {
    state.graphing.expressions.push(createGraphExpression(state.graphing.expressions.length));
  }
}

export function commitGraphExpression(index) {
  const expression = state.graphing.expressions[index];
  if (!expression) {
    return;
  }

  expression.plottedValue = expression.value;
  expression.error = false;

  if (expression.plottedValue.trim()) {
    ensureTrailingGraphExpression();
    if (track === inactive) return;
    const valid = state.graphing.expressions.filter(item => {
      if (!item.plottedValue.trim() || item.visible === false) return false;
      try { return canEvaluateGraphExpression(normalizeGraphExpression(item.plottedValue), state.graphing.angle); }
      catch { return false; }
    });
    if (valid.includes(expression)) track('plot', {
      expression: expression.plottedValue,
      visible: new Set(valid.map(item => item.plottedValue.trim())).size
    });
  }
}

export function setGraphExpression(index, value) {
  const expression = state.graphing.expressions[index];
  if (!expression) {
    return;
  }
  expression.value = value;
  expression.error = false;
  if (state.graphing.analysisExpressionIndex === index) {
    state.graphing.analysisData = null;
  }
  state.graphing.activeExpressionIndex = index;
}

function getActiveGraphExpressionSelection(expression) {
  const start = Number.isInteger(state.graphing.activeExpressionSelectionStart)
    ? state.graphing.activeExpressionSelectionStart
    : expression.value.length;
  const end = Number.isInteger(state.graphing.activeExpressionSelectionEnd)
    ? state.graphing.activeExpressionSelectionEnd
    : start;
  const boundedStart = Math.max(0, Math.min(start, expression.value.length));
  const boundedEnd = Math.max(boundedStart, Math.min(end, expression.value.length));
  return { start: boundedStart, end: boundedEnd };
}

export function insertGraphToken(token) {
  const expression = state.graphing.expressions[state.graphing.activeExpressionIndex] || state.graphing.expressions[0];
  if (!expression) {
    return;
  }
  const { start, end } = getActiveGraphExpressionSelection(expression);
  expression.value = `${expression.value.slice(0, start)}${token}${expression.value.slice(end)}`;
  const nextCursor = token.endsWith('()') ? start + token.length - 1 : start + token.length;
  state.graphing.activeExpressionSelectionStart = nextCursor;
  state.graphing.activeExpressionSelectionEnd = nextCursor;
  expression.error = false;
}

export function backspaceGraphExpression() {
  const expression = state.graphing.expressions[state.graphing.activeExpressionIndex] || state.graphing.expressions[0];
  if (!expression) {
    return;
  }
  const { start, end } = getActiveGraphExpressionSelection(expression);
  if (start !== end) {
    expression.value = `${expression.value.slice(0, start)}${expression.value.slice(end)}`;
    state.graphing.activeExpressionSelectionStart = start;
    state.graphing.activeExpressionSelectionEnd = start;
  } else if (start > 0) {
    const nextCursor = start - 1;
    expression.value = `${expression.value.slice(0, nextCursor)}${expression.value.slice(end)}`;
    state.graphing.activeExpressionSelectionStart = nextCursor;
    state.graphing.activeExpressionSelectionEnd = nextCursor;
  }
  expression.error = false;
}

export function clearGraphExpression() {
  const expression = state.graphing.expressions[state.graphing.activeExpressionIndex] || state.graphing.expressions[0];
  if (!expression) {
    return;
  }
  expression.value = '';
  state.graphing.activeExpressionSelectionStart = 0;
  state.graphing.activeExpressionSelectionEnd = 0;
  expression.error = false;
}

export function toggleGraphExpressionVisibility(index) {
  const expression = state.graphing.expressions[index];
  if (!expression || !expression.plottedValue.trim()) {
    return;
  }

  expression.visible = expression.visible === false ? true : false;
}

export function removeGraphExpression(index) {
  if (index < 0 || index >= state.graphing.expressions.length) {
    return;
  }

  const expression = state.graphing.expressions[index];
  const isTrailingEmptyRow = index === state.graphing.expressions.length - 1 && !expression.plottedValue.trim();
  if (isTrailingEmptyRow) {
    return;
  }

  state.graphing.expressions.splice(index, 1);
  ensureTrailingGraphExpression();

  if (state.graphing.stylePanelExpressionIndex === index) {
    state.graphing.stylePanelExpressionIndex = null;
  } else if (typeof state.graphing.stylePanelExpressionIndex === 'number' && state.graphing.stylePanelExpressionIndex > index) {
    state.graphing.stylePanelExpressionIndex -= 1;
  }

  if (state.graphing.styleMenuExpressionIndex === index) {
    state.graphing.styleMenuExpressionIndex = null;
  } else if (typeof state.graphing.styleMenuExpressionIndex === 'number' && state.graphing.styleMenuExpressionIndex > index) {
    state.graphing.styleMenuExpressionIndex -= 1;
  }

  if (state.graphing.analysisExpressionIndex === index) {
    state.graphing.analysisExpressionIndex = null;
    state.graphing.analysisData = null;
  } else if (typeof state.graphing.analysisExpressionIndex === 'number' && state.graphing.analysisExpressionIndex > index) {
    state.graphing.analysisExpressionIndex -= 1;
  }

  if (state.graphing.activeExpressionIndex >= state.graphing.expressions.length) {
    state.graphing.activeExpressionIndex = Math.max(0, state.graphing.expressions.length - 1);
  } else if (state.graphing.activeExpressionIndex > index) {
    state.graphing.activeExpressionIndex -= 1;
  }
}

export function setGraphExpressionColor(index, color) {
  const expression = state.graphing.expressions[index];
  if (!expression || !color) {
    return;
  }

  expression.color = color;
}

export function setGraphExpressionLineStyle(index, lineStyle) {
  const expression = state.graphing.expressions[index];
  if (!expression) {
    return;
  }

  expression.lineStyle = ['solid', 'dash', 'dot'].includes(lineStyle) ? lineStyle : 'solid';
}

export async function openGraphExpressionAnalysis(index) {
  const expression = state.graphing.expressions[index];
  if (!expression) {
    return;
  }

  if (expression.value !== expression.plottedValue) {
    commitGraphExpression(index);
  }

  if (!expression.plottedValue.trim()) {
    return;
  }

  try {
    await ensureNerdamerLoaded();
  } catch (error) {
    console.warn('Unable to load nerdamer for graph analysis.', error);
  }

  state.graphing.analysisExpressionIndex = index;
  state.graphing.analysisData = buildGraphAnalysisPayload(expression.plottedValue, state.graphing.angle);
  state.graphing.activeExpressionIndex = index;
  state.graphing.mobileView = 'editor';
  state.graphing.stylePanelExpressionIndex = null;
  state.graphing.styleMenuExpressionIndex = null;
  state.graphing.settingsOpen = false;
  state.graphing.openMenu = null;
}

export function closeGraphExpressionAnalysis() {
  state.graphing.analysisExpressionIndex = null;
  state.graphing.analysisData = null;
}

export function setGraphMobileView(view) {
  if (view === 'graph' || view === 'editor') {
    state.graphing.mobileView = view;
  }
}

export function resetGraphViewport() {
  state.graphing.viewport.xMin = -10;
  state.graphing.viewport.xMax = 10;
  state.graphing.viewport.yMin = -10;
  state.graphing.viewport.yMax = 10;
  state.graphing.isManualAdjustment = false;
}

export function zoomGraph(action, anchor = null) {
  const viewport = state.graphing.viewport;
  if (action === 'reset') {
    resetGraphViewport();
    return;
  }

  state.graphing.isManualAdjustment = true;

  const factor = action === 'in' ? 0.8 : 1.25;
  const width = viewport.xMax - viewport.xMin;
  const height = viewport.yMax - viewport.yMin;
  const nextWidth = width * factor;
  const nextHeight = height * factor;

  if (anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y) && width > 0 && height > 0) {
    const anchorRatioX = (anchor.x - viewport.xMin) / width;
    const anchorRatioY = (anchor.y - viewport.yMin) / height;

    viewport.xMin = anchor.x - (anchorRatioX * nextWidth);
    viewport.xMax = viewport.xMin + nextWidth;
    viewport.yMin = anchor.y - (anchorRatioY * nextHeight);
    viewport.yMax = viewport.yMin + nextHeight;
    return;
  }

  const centerX = (viewport.xMin + viewport.xMax) / 2;
  const centerY = (viewport.yMin + viewport.yMax) / 2;
  const halfWidth = nextWidth / 2;
  const halfHeight = nextHeight / 2;

  viewport.xMin = centerX - halfWidth;
  viewport.xMax = centerX + halfWidth;
  viewport.yMin = centerY - halfHeight;
  viewport.yMax = centerY + halfHeight;
}

export function panGraph(deltaX, deltaY) {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) {
    return;
  }

  state.graphing.isManualAdjustment = true;
  state.graphing.viewport.xMin += deltaX;
  state.graphing.viewport.xMax += deltaX;
  state.graphing.viewport.yMin += deltaY;
  state.graphing.viewport.yMax += deltaY;
}

export function updateGraph() {
  const activeExpressions = state.graphing.expressions.filter((expression) => expression.plottedValue.trim());
  let hasError = false;

  for (const expression of state.graphing.expressions) {
    if (!expression.plottedValue.trim()) {
      expression.error = false;
      continue;
    }

    try {
      expression.error = !canEvaluateGraphExpression(normalizeGraphExpression(expression.plottedValue), state.graphing.angle);
      if (expression.error) {
        hasError = true;
      }
    } catch {
      expression.error = true;
      hasError = true;
    }
  }

  if (hasError) {
    state.graphing.status = t('graph.checkHighlightedExpression');
  } else if (activeExpressions.length) {
    state.graphing.status = t('graph.plottingExpressions', { count: activeExpressions.length });
  } else {
    state.graphing.status = t('graph.enterExpression');
  }

  drawGraph();
}

export function updateGraphHover(clientX, clientY) {
  const canvas = document.getElementById('graph-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    clearGraphHover({ redraw: false });
    return;
  }

  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    clearGraphHover({ redraw: false });
    return;
  }

  const mouseX = clientX - rect.left;
  const mouseY = clientY - rect.top;
  if (mouseX < 0 || mouseX > rect.width || mouseY < 0 || mouseY > rect.height) {
    clearGraphHover();
    return;
  }

  const nextHoverPoint = findGraphHoverPoint(mouseX, mouseY, rect.width, rect.height);
  if (isSameGraphHoverPoint(state.graphing.hoverPoint, nextHoverPoint)) {
    return;
  }

  state.graphing.hoverPoint = nextHoverPoint;
  drawGraph();
}

export function clearGraphHover({ redraw = true } = {}) {
  if (!state.graphing.hoverPoint) {
    return;
  }

  state.graphing.hoverPoint = null;
  if (redraw) {
    drawGraph();
  }
}

function canEvaluateGraphExpression(expression, angle) {
  const probeValues = [0, 1, -1, 2, -2, 0.5, -0.5, Math.PI, -Math.PI];

  for (const x of probeValues) {
    try {
      const value = evaluateScientificExpression(expression, { x, angle });
      if (Number.isFinite(value)) {
        return true;
      }
    } catch {
      // Continue probing until a finite sample succeeds.
    }
  }

  return false;
}

export function drawGraph() {
  const canvas = document.getElementById('graph-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    return;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const cssWidth = Math.max(320, Math.round(canvas.clientWidth || 1200));
  const cssHeight = Math.max(240, Math.round(canvas.clientHeight || 640));

  if (canvas.width !== Math.round(cssWidth * dpr) || canvas.height !== Math.round(cssHeight * dpr)) {
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const { xMin, xMax, yMin, yMax } = state.graphing.viewport;
  const xRange = xMax - xMin;
  const yRange = yMax - yMin;
  const toScreenX = (value) => ((value - xMin) / xRange) * cssWidth;
  const toScreenY = (value) => cssHeight - (((value - yMin) / yRange) * cssHeight);
  const xAxisY = toScreenY(0);
  const yAxisX = toScreenX(0);
  const palette = getGraphPalette();

  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  for (let x = Math.floor(xMin); x <= Math.ceil(xMax); x += 1) {
    const screenX = toScreenX(x);
    ctx.beginPath();
    ctx.strokeStyle = x % 5 === 0 ? palette.gridMajor : palette.gridMinor;
    ctx.lineWidth = x % 5 === 0 ? 1 : 0.8;
    ctx.moveTo(screenX, 0);
    ctx.lineTo(screenX, cssHeight);
    ctx.stroke();
  }

  for (let y = Math.floor(yMin); y <= Math.ceil(yMax); y += 1) {
    const screenY = toScreenY(y);
    ctx.beginPath();
    ctx.strokeStyle = y % 5 === 0 ? palette.gridMajor : palette.gridMinor;
    ctx.lineWidth = y % 5 === 0 ? 1 : 0.8;
    ctx.moveTo(0, screenY);
    ctx.lineTo(cssWidth, screenY);
    ctx.stroke();
  }

  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1.2;
  if (yAxisX >= 0 && yAxisX <= cssWidth) {
    ctx.beginPath();
    ctx.moveTo(yAxisX, cssHeight);
    ctx.lineTo(yAxisX, 0);
    ctx.stroke();
  }
  if (xAxisY >= 0 && xAxisY <= cssHeight) {
    ctx.beginPath();
    ctx.moveTo(0, xAxisY);
    ctx.lineTo(cssWidth, xAxisY);
    ctx.stroke();
  }

  drawAxisDecorations(ctx, cssWidth, cssHeight, xAxisY, yAxisX, toScreenX, toScreenY, xMin, xMax, yMin, yMax, palette.label);

  const backgroundLuminance = getHexColorLuminance(palette.background);
  for (const expression of state.graphing.expressions) {
    if (!expression.plottedValue.trim() || expression.error || expression.visible === false) {
      continue;
    }

    ctx.beginPath();
    const lineWidth = Number(state.graphing.lineThickness) || 2;
    ctx.setLineDash(getGraphLineDash(expression.lineStyle));
    let started = false;
    let previousY = null;

    for (let px = 0; px <= cssWidth; px += 1) {
      const x = xMin + ((px / cssWidth) * xRange);
      let y;
      try {
        y = evaluateScientificExpression(normalizeGraphExpression(expression.plottedValue), { x, angle: state.graphing.angle });
      } catch {
        started = false;
        previousY = null;
        continue;
      }

      const py = toScreenY(y);
      if (!Number.isFinite(py) || py < -cssHeight * 3 || py > cssHeight * 4) {
        started = false;
        previousY = null;
        continue;
      }

      if (!started || (previousY != null && Math.abs(py - previousY) > cssHeight * 0.5)) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
      previousY = py;
    }

    const lineLuminance = getHexColorLuminance(expression.color);
    const contrast = (Math.max(backgroundLuminance, lineLuminance) + 0.05)
      / (Math.min(backgroundLuminance, lineLuminance) + 0.05);
    if (contrast < 3) {
      ctx.strokeStyle = palette.label;
      ctx.lineWidth = lineWidth + 3;
      ctx.stroke();
    }
    ctx.strokeStyle = expression.color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (state.graphing.hoverPoint && isGraphHoverPointVisible(state.graphing.hoverPoint)) {
    drawGraphHoverCallout(ctx, state.graphing.hoverPoint, cssWidth, cssHeight, toScreenX, toScreenY, palette);
  } else if (state.graphing.hoverPoint) {
    state.graphing.hoverPoint = null;
  }
}

function findGraphHoverPoint(mouseX, mouseY, cssWidth, cssHeight) {
  const visibleExpressions = state.graphing.expressions
    .map((expression, index) => ({ expression, index }))
    .filter(({ expression }) => expression.plottedValue.trim() && !expression.error && expression.visible !== false);

  if (!visibleExpressions.length) {
    return null;
  }

  const { xMin, xMax, yMin, yMax } = state.graphing.viewport;
  const xRange = xMax - xMin;
  const yRange = yMax - yMin;
  const toScreenY = (value) => cssHeight - (((value - yMin) / yRange) * cssHeight);
  const hoverDistanceThreshold = Math.max(48, (Number(state.graphing.lineThickness) || 2) * 12);
  const sampleRadius = hoverDistanceThreshold + 16;
  let bestMatch = null;
  let bestDistance = Infinity;

  for (const { expression, index } of visibleExpressions) {
    const normalizedExpression = normalizeGraphExpression(expression.plottedValue);

    for (let offset = -sampleRadius; offset <= sampleRadius; offset += 2) {
      const sampleScreenX = Math.max(0, Math.min(cssWidth, mouseX + offset));
      const x = xMin + ((sampleScreenX / cssWidth) * xRange);
      let y;

      try {
        y = evaluateScientificExpression(normalizedExpression, { x, angle: state.graphing.angle });
      } catch {
        continue;
      }

      const sampleScreenY = toScreenY(y);
      if (!Number.isFinite(sampleScreenY) || sampleScreenY < -cssHeight * 3 || sampleScreenY > cssHeight * 4) {
        continue;
      }

      const distance = Math.hypot(sampleScreenX - mouseX, sampleScreenY - mouseY);
      if (distance >= bestDistance) {
        continue;
      }

      bestDistance = distance;
      bestMatch = {
        expressionIndex: index,
        x,
        y,
        color: expression.color
      };
    }
  }

  return bestDistance <= hoverDistanceThreshold ? bestMatch : null;
}

function isSameGraphHoverPoint(previousPoint, nextPoint) {
  if (!previousPoint && !nextPoint) {
    return true;
  }

  if (!previousPoint || !nextPoint) {
    return false;
  }

  return previousPoint.expressionIndex === nextPoint.expressionIndex
    && Math.abs(previousPoint.x - nextPoint.x) < 1e-6
    && Math.abs(previousPoint.y - nextPoint.y) < 1e-6;
}

function isGraphHoverPointVisible(hoverPoint) {
  const expression = state.graphing.expressions[hoverPoint.expressionIndex];
  return Boolean(expression?.plottedValue.trim() && !expression.error && expression.visible !== false);
}

function drawGraphHoverCallout(ctx, hoverPoint, cssWidth, cssHeight, toScreenX, toScreenY, palette) {
  const pointX = toScreenX(hoverPoint.x);
  const pointY = toScreenY(hoverPoint.y);
  if (!Number.isFinite(pointX) || !Number.isFinite(pointY)) {
    return;
  }

  const styles = getComputedStyle(document.documentElement);
  const tooltipBackground = styles.getPropertyValue('--panel').trim() || 'rgba(34, 34, 38, 0.96)';
  const tooltipBorder = styles.getPropertyValue('--border-subtle').trim() || 'rgba(255, 255, 255, 0.18)';
  const tooltipText = styles.getPropertyValue('--text').trim() || palette.label;
  const tooltipShadow = 'rgba(0, 0, 0, 0.35)';
  const label = `(${formatNumber(hoverPoint.x)}, ${formatNumber(hoverPoint.y)})`;
  const radius = 5;
  const pointRadius = 4;
  const paddingX = 10;
  const paddingY = 6;
  const calloutGap = 14;
  const tooltipHeight = 28;

  ctx.save();
  ctx.font = '12px "Calculator UI", "Segoe UI", system-ui, sans-serif';
  const textWidth = ctx.measureText(label).width;
  const tooltipWidth = Math.max(76, Math.ceil(textWidth + (paddingX * 2)));
  let tooltipX = pointX + calloutGap;
  let tooltipY = pointY - tooltipHeight - 8;

  if (tooltipX + tooltipWidth > cssWidth - 8) {
    tooltipX = pointX - tooltipWidth - calloutGap;
  }
  if (tooltipX < 8) {
    tooltipX = Math.max(8, Math.min(cssWidth - tooltipWidth - 8, pointX - (tooltipWidth / 2)));
  }
  tooltipY = Math.max(8, Math.min(cssHeight - tooltipHeight - 8, tooltipY));

  ctx.fillStyle = hoverPoint.color;
  ctx.beginPath();
  ctx.arc(pointX, pointY, pointRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.shadowColor = tooltipShadow;
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = tooltipBackground;
  drawRoundedRect(ctx, tooltipX, tooltipY, tooltipWidth, tooltipHeight, radius);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1;
  ctx.strokeStyle = tooltipBorder;
  drawRoundedRect(ctx, tooltipX, tooltipY, tooltipWidth, tooltipHeight, radius);
  ctx.stroke();

  ctx.fillStyle = tooltipText;
  ctx.textBaseline = 'middle';
  ctx.fillText(label, tooltipX + paddingX, tooltipY + (tooltipHeight / 2));
  ctx.restore();
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const boundedRadius = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + boundedRadius, y);
  ctx.arcTo(x + width, y, x + width, y + height, boundedRadius);
  ctx.arcTo(x + width, y + height, x, y + height, boundedRadius);
  ctx.arcTo(x, y + height, x, y, boundedRadius);
  ctx.arcTo(x, y, x + width, y, boundedRadius);
  ctx.closePath();
}

function getGraphLineDash(lineStyle) {
  if (lineStyle === 'dash') {
    return [10, 6];
  }
  if (lineStyle === 'dot') {
    return [2, 6];
  }
  return [];
}

function normalizeGraphExpression(expression) {
  return String(expression || '').replace(/,/g, '.').trim() || '0';
}

export function createGraphEvaluator(expression, angle, variable = 'x') {
  let normalized = normalizeGraphExpression(expression);
  if (variable === 'y') {
    // The tokenizer treats consecutive letters as one identifier. A digit
    // can start an implicit product, so a word boundary would miss 2y.
    normalized = normalized.replace(/[a-z]+/gi, name => name.toLowerCase() === 'y' ? 'x' : name);
  }
  return (x) => evaluateGraphAnalysisValue(normalized, x, angle);
}

export function analyzeGraphExpression(expression, angle) {
  return buildGraphAnalysisPayload(expression, angle);
}

const GRAPH_ANALYSIS_STRINGS = {
  get title() { return t('graph.analysis.title'); },
  get domain() { return t('graph.analysis.domain'); },
  get range() { return t('graph.analysis.range'); },
  get xIntercept() { return t('graph.analysis.xIntercept'); },
  get yIntercept() { return t('graph.analysis.yIntercept'); },
  get minima() { return t('graph.analysis.minima'); },
  get maxima() { return t('graph.analysis.maxima'); },
  get inflectionPoints() { return t('graph.analysis.inflectionPoints'); },
  get verticalAsymptotes() { return t('graph.analysis.verticalAsymptotes'); },
  get horizontalAsymptotes() { return t('graph.analysis.horizontalAsymptotes'); },
  get obliqueAsymptotes() { return t('graph.analysis.obliqueAsymptotes'); },
  get parity() { return t('graph.analysis.parity'); },
  get period() { return t('graph.analysis.period'); },
  get monotonicity() { return t('graph.analysis.monotonicity'); },
  get domainNone() { return t('graph.analysis.domainNone'); },
  get rangeNone() { return t('graph.analysis.rangeNone'); },
  get xInterceptNone() { return t('graph.analysis.xInterceptNone'); },
  get yInterceptNone() { return t('graph.analysis.yInterceptNone'); },
  get minimaNone() { return t('graph.analysis.minimaNone'); },
  get maximaNone() { return t('graph.analysis.maximaNone'); },
  get inflectionNone() { return t('graph.analysis.inflectionNone'); },
  get verticalAsymptotesNone() { return t('graph.analysis.verticalAsymptotesNone'); },
  get horizontalAsymptotesNone() { return t('graph.analysis.horizontalAsymptotesNone'); },
  get obliqueAsymptotesNone() { return t('graph.analysis.obliqueAsymptotesNone'); },
  get parityUnknown() { return t('graph.analysis.parityUnknown'); },
  get parityOdd() { return t('graph.analysis.parityOdd'); },
  get parityEven() { return t('graph.analysis.parityEven'); },
  get parityNeither() { return t('graph.analysis.parityNeither'); },
  get periodicityUnknown() { return t('graph.analysis.periodicityUnknown'); },
  get periodicityNotPeriodic() { return t('graph.analysis.periodicityNotPeriodic'); },
  get monotonicityConstant() { return t('graph.analysis.monotonicityConstant'); },
  get monotonicityIncreasing() { return t('graph.analysis.monotonicityIncreasing'); },
  get monotonicityDecreasing() { return t('graph.analysis.monotonicityDecreasing'); },
  get monotonicityUnknown() { return t('graph.analysis.monotonicityUnknown'); },
  get monotonicityError() { return t('graph.analysis.monotonicityError'); },
  get featureTooComplexPlural() { return t('graph.analysis.featureTooComplexPlural'); },
  get analysisCouldNotBePerformed() { return t('graph.analysis.analysisCouldNotBePerformed'); },
  get analysisNotSupported() { return t('graph.analysis.analysisNotSupported'); },
  get variableIsNotX() { return t('graph.analysis.variableIsNotX'); }
};

function buildGraphAnalysisPayload(expressionText, angle) {
  const normalizedExpression = normalizeGraphExpression(expressionText);

  if (!normalizedExpression || /[<>]=?|=/.test(normalizedExpression)) {
    return {
      expressionDisplay: formatExpressionText(expressionText),
      error: GRAPH_ANALYSIS_STRINGS.analysisNotSupported,
      items: []
    };
  }

  try {
    tokenize(normalizedExpression);
  } catch {
    return {
      expressionDisplay: formatExpressionText(expressionText),
      error: GRAPH_ANALYSIS_STRINGS.analysisCouldNotBePerformed,
      items: []
    };
  }

  const variableNames = getGraphAnalysisVariables(normalizedExpression);
  if (variableNames.some((name) => name !== 'x')) {
    return {
      expressionDisplay: formatExpressionText(expressionText),
      error: GRAPH_ANALYSIS_STRINGS.variableIsNotX,
      items: []
    };
  }

  if (!variableNames.length) {
    return buildConstantGraphAnalysis(normalizedExpression, angle);
  }

  let ast;
  try {
    ast = parseScientificExpressionAst(normalizedExpression);
  } catch {
    // The evaluator can also handle expressions outside this subset.
  }
  const exactAnalysis = buildExactElementaryGraphAnalysis(normalizedExpression, ast, angle);
  if (exactAnalysis) {
    return exactAnalysis;
  }

  const transformed = buildTransformedGraphAnalysis(normalizedExpression, ast, angle)
    ?? buildExactBaseTrigonometricGraphAnalysis(normalizedExpression, angle);
  if (transformed) {
    return transformed;
  }

  return buildSumAnalysis(normalizedExpression, ast, angle)
    ?? buildSineEnvelopeAnalysis(normalizedExpression, ast, angle)
    ?? buildNumericGraphAnalysis(normalizedExpression, angle);
}

function getGraphAnalysisVariables(expression) {
  const tokens = tokenize(expression);
  const variables = new Set();

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type !== 'identifier') {
      continue;
    }

    if (['pi', 'e'].includes(token.value)) {
      continue;
    }

    if (tokens[index + 1]?.value === '(') {
      continue;
    }

    variables.add(token.value);
  }

  return Array.from(variables);
}

function buildConstantGraphAnalysis(expression, angle) {
  let constantValue;

  try {
    constantValue = evaluateScientificExpression(expression, { x: 0, angle });
  } catch {
    return {
      expressionDisplay: formatExpressionText(expression),
      error: GRAPH_ANALYSIS_STRINGS.analysisCouldNotBePerformed,
      items: []
    };
  }

  const displayExpression = formatExpressionText(expression);
  const xIntercept = Math.abs(constantValue) <= 1e-9 ? 'x ∈ ℝ' : '∅';

  return {
    expressionDisplay: displayExpression,
    error: null,
    items: [
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.domain, values: ['x ∈ ℝ'] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.range, values: [`y ∈ {${displayExpression}}`] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.xIntercept, values: [xIntercept] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.yIntercept, values: [`y = ${displayExpression}`] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.minima, values: [GRAPH_ANALYSIS_STRINGS.minimaNone] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.maxima, values: [GRAPH_ANALYSIS_STRINGS.maximaNone] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.inflectionPoints, values: [GRAPH_ANALYSIS_STRINGS.inflectionNone] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.verticalAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.verticalAsymptotesNone] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.horizontalAsymptotes, values: [`y = ${displayExpression}`] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.obliqueAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.obliqueAsymptotesNone] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.parity, values: [GRAPH_ANALYSIS_STRINGS.parityEven] },
      { kind: 'grid', title: GRAPH_ANALYSIS_STRINGS.monotonicity, rows: [{ expression: '(-∞, ∞)', direction: GRAPH_ANALYSIS_STRINGS.monotonicityConstant }] }
    ]
  };
}

function exactGraphResult(expression, {
  domain = 'x ∈ ℝ', range, roots = [], y0, minima = [], maxima = [], bends = [],
  poles = [], limits = [], oblique = [], parity = GRAPH_ANALYSIS_STRINGS.parityNeither, rows, period
}) {
  const strings = GRAPH_ANALYSIS_STRINGS;
  const field = (title, values, empty) => values.length
    ? { kind: 'math', title, values }
    : { kind: 'text', title, values: [empty] };
  const items = [
    field(strings.domain, [domain]),
    field(strings.range, [range]),
    field(strings.xIntercept, roots, strings.xInterceptNone),
    field(strings.yIntercept, Number.isFinite(y0) ? [formatGraphEquality('y', y0)] : [], strings.yInterceptNone),
    field(strings.minima, minima, strings.minimaNone),
    field(strings.maxima, maxima, strings.maximaNone),
    field(strings.inflectionPoints, bends, strings.inflectionNone),
    field(strings.verticalAsymptotes, poles, strings.verticalAsymptotesNone),
    field(strings.horizontalAsymptotes, limits, strings.horizontalAsymptotesNone),
    field(strings.obliqueAsymptotes, oblique, strings.obliqueAsymptotesNone),
    { kind: 'text', title: strings.parity, values: [parity] }
  ];
  if (period) {
    items.push({ kind: period === strings.periodicityNotPeriodic ? 'text' : 'math', title: strings.period, values: [period] });
  }
  items.push({ kind: 'grid', title: strings.monotonicity, rows });
  return { expressionDisplay: formatExpressionText(expression), error: null, items };
}

function graphDirection(increasing, interval = '(-∞, ∞)') {
  const direction = increasing ? GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing : GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing;
  return { expression: interval, direction };
}

function graphExponential(node, angle) {
  const natural = node.type === 'call' && node.name === 'exp';
  if (!natural && node.operator !== '^') return null;
  const base = natural ? Math.E : tryGetScientificAstConstant(node.left, angle);
  const linear = extractScientificLinearTerm(natural ? node.argument : node.right, angle);
  if (!Number.isFinite(base) || base <= 0 || base === 1 || !linear?.slope ||
      !Number.isFinite(linear.slope) || !Number.isFinite(linear.intercept)) return null;
  return { base, ...linear, increasing: (base > 1) === (linear.slope > 0) };
}

function constantGraphResult(expression, value) {
  const strings = GRAPH_ANALYSIS_STRINGS;
  const text = formatGraphAnalysisNumber(value);
  return exactGraphResult(expression, {
    range: `y ∈ [${text}, ${text}]`, roots: value === 0 ? ['x ∈ ℝ'] : [],
    y0: value, limits: [formatGraphEquality('y', value)], parity: strings.parityEven,
    rows: [{ expression: '(-∞, ∞)', direction: strings.monotonicityConstant }]
  });
}

// Recover [constant, linear, quadratic] coefficients for low-degree
// quotients. Reject higher degrees and non-polynomial subexpressions.
function graphQuadratic(node, angle) {
  const line = extractScientificLinearTerm(node, angle);
  if (line) return [line.intercept, line.slope, 0];
  if (node.type === 'unary') {
    const p = graphQuadratic(node.argument, angle);
    return p?.map(v => node.operator === '-' ? -v : v);
  }
  if (node.type !== 'binary') return null;
  const a = graphQuadratic(node.left, angle);
  const b = graphQuadratic(node.right, angle);
  if (!a || !b) return null;
  switch (node.operator) {
    case '+': return a.map((v, i) => v + b[i]);
    case '-': return a.map((v, i) => v - b[i]);
    case '/': return b[0] && !b[1] && !b[2] ? a.map(v => v / b[0]) : null;
    case '^':
      return b[0] === 2 && !b[1] && !b[2] && !a[2]
        ? [a[0] ** 2, 2 * a[0] * a[1], a[1] ** 2] : null;
    case '*':
      if ((a[2] && (b[1] || b[2])) || (b[2] && a[1])) return null;
      return [a[0] * b[0], a[0] * b[1] + a[1] * b[0], a[0] * b[2] + a[1] * b[1] + a[2] * b[0]];
    default: return null;
  }
}

function graphQuadraticRoots([c, b, a]) {
  if (!a) return b ? [-c / b] : [];
  const disc = b * b - 4 * a * c;
  if (disc < 0) return [];
  if (!disc) return [-b / (2 * a)];
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(disc)) / 2;
  return [q / a, c / q].sort((x, y) => x - y);
}

// A cubic in one part of the quotient can have a stationary inflection
// at zero. Solve the derivative instead of treating each tiny value near
// infinity as a root. Restrict this shortcut to unshifted monomials.
function buildCubicRatioAnalysis(expression, ast, angle) {
  const cubic = node => {
    const family = extractGraphFamily(node, angle);
    if (family?.func !== 'power' || family.base !== 3 || family.linear.intercept) return null;
    return { a: family.amplitude * family.linear.slope ** 3, c: family.offset };
  };
  const denominator = cubic(ast.right);
  const k = tryGetScientificAstConstant(ast.left, angle);
  const f = formatGraphAnalysisNumber;
  const strings = GRAPH_ANALYSIS_STRINGS;
  if (denominator?.a && Number.isFinite(k) && k) {
    const { a, c } = denominator;
    const pole = Math.cbrt(-c / a);
    const intervals = [`(-∞, ${f(pole)})`, `(${f(pole)}, ∞)`];
    const bends = c ? [0, Math.cbrt(c / (2 * a))].sort((x, y) => x - y) : [];
    return exactGraphResult(expression, {
      domain: 'x ∈ ' + intervals.join(' ∪ '), range: 'y ∈ (-∞, 0) ∪ (0, ∞)', y0: k / c,
      poles: [formatGraphEquality('x', pole)], limits: ['y = 0'],
      bends: bends.map(x => formatGraphPoint(x, k / (a * x ** 3 + c))),
      parity: c ? strings.parityNeither : strings.parityOdd,
      rows: intervals.map(interval => graphDirection(k * a < 0, interval))
    });
  }
  const numerator = cubic(ast.left);
  const bottom = graphQuadratic(ast.right, angle);
  if (!numerator?.a || numerator.c || !bottom || bottom[1] || bottom[0] * bottom[2] <= 0) return null;
  const slope = numerator.a / bottom[2];
  const radius = Math.sqrt(3 * bottom[0] / bottom[2]);
  const line = formatGraphLine(slope, 0);
  return exactGraphResult(expression, {
    range: 'y ∈ ℝ', roots: ['x = 0'], y0: 0, parity: strings.parityOdd,
    bends: [-radius, 0, radius].map(x => formatGraphPoint(x, 0.75 * slope * x)),
    oblique: [line + ' as x → −∞', line + ' as x → ∞'], rows: [graphDirection(slope > 0)]
  });
}

function buildRationalGraphAnalysis(expression, ast, angle) {
  const top = graphQuadratic(ast.left, angle);
  const bottom = graphQuadratic(ast.right, angle);
  if (!top || !bottom || top.every(v => !v) || ![...top, ...bottom].every(Number.isFinite)) return null;
  const [c, b, a] = bottom;
  if (!a && !b) return null;
  const f = formatGraphAnalysisNumber;
  const strings = GRAPH_ANALYSIS_STRINGS;
  const missing = graphQuadraticRoots(bottom);
  const cuts = ['-∞', ...missing.map(f), '∞'];
  const intervals = cuts.slice(1).map((end, i) => `(${cuts[i]}, ${end})`);
  const result = {
    domain: missing.length ? 'x ∈ ' + intervals.join(' ∪ ') : 'x ∈ ℝ',
    poles: missing.map(x => formatGraphEquality('x', x)),
    roots: graphQuadraticRoots(top).filter(x => !missing.some(r => Math.abs(r - x) < 1e-12))
      .map(x => formatGraphEquality('x', x)),
    y0: top[0] / c
  };
  const split = x => `y ∈ (-∞, ${f(x)}) ∪ (${f(x)}, ∞)`;
  if (!a) {
    // Polynomial division gives m(x-p) + k + r/(x-p). A zero
    // remainder leaves a hole, even though the limit is finite.
    const p = -c / b;
    const m = top[2] / b;
    const k = (top[1] + 2 * p * top[2]) / b;
    const r = (top[0] * b * b - top[1] * c * b + top[2] * c * c) / (b ** 3);
    if (![p, m, k, r].every(Number.isFinite) || (!m && !r)) return null;
    if (!p && !k) result.parity = strings.parityOdd;
    if (!m) result.limits = [formatGraphEquality('y', k)];
    else {
      const line = formatGraphLine(m, k - m * p);
      result.oblique = [line + ' as x → −∞', line + ' as x → ∞'];
    }
    if (!r) result.poles = [];
    if (m * r > 0) {
      const dx = Math.sqrt(r / m);
      const dy = 2 * m * dx;
      result.range = `y ∈ (-∞, ${f(k - Math.abs(dy))}] ∪ [${f(k + Math.abs(dy))}, ∞)`;
      result.minima = [formatGraphPoint(p + Math.sign(m) * dx, k + Math.abs(dy))];
      result.maxima = [formatGraphPoint(p - Math.sign(m) * dx, k - Math.abs(dy))];
      const points = ['-∞', f(p - dx), f(p), f(p + dx), '∞'];
      result.rows = points.slice(1).map((end, i) =>
        graphDirection((i === 0 || i === 3) === (m > 0), `(${points[i]}, ${end})`));
    } else {
      result.range = !m || !r ? split(k) : 'y ∈ ℝ';
      result.rows = intervals.map(interval => graphDirection(m ? m > 0 : r < 0, interval));
    }
    return exactGraphResult(expression, result);
  }

  // k + r/((x-p)² + d). The limiting value k is excluded. The
  // vertex is the only possible extremum away from the poles.
  const k = top[2] / a;
  if (top[1] * a !== top[2] * b) return null;
  const p = -b / (2 * a);
  const d = (4 * a * c - b * b) / (4 * a * a);
  const r = (top[0] - k * c) / a;
  if (![k, p, d, r].every(Number.isFinite) || !r) return null;
  const positive = r > 0;
  const limit = f(k);
  result.limits = [formatGraphEquality('y', k)];
  if (!p) result.parity = strings.parityEven;
  if (!d) {
    result.range = positive ? `y ∈ (${limit}, ∞)` : `y ∈ (-∞, ${limit})`;
  } else {
    const v = k + r / d;
    result[positive ? 'maxima' : 'minima'] = [formatGraphPoint(p, v)];
    if (d > 0) {
      result.range = positive ? `y ∈ (${limit}, ${f(v)}]` : `y ∈ [${f(v)}, ${limit})`;
      const dx = Math.sqrt(d / 3);
      result.bends = [p - dx, p + dx].map(x => formatGraphPoint(x, k + 0.75 * r / d));
    } else {
      result.range = positive ? `y ∈ (-∞, ${f(v)}] ∪ (${limit}, ∞)` : `y ∈ (-∞, ${limit}) ∪ [${f(v)}, ∞)`;
    }
  }
  const points = d < 0 ? [cuts[0], cuts[1], f(p), cuts[2], '∞'] : ['-∞', f(p), '∞'];
  result.rows = points.slice(1).map((end, i) =>
    graphDirection((i < (points.length - 1) / 2) === positive, `(${points[i]}, ${end})`));
  return exactGraphResult(expression, result);
}

// Complete the square before applying the outer function. The vertex,
// any cusps and the changes of curvature need not lie on the sample grid.
function buildQuadraticComposition(expression, ast, angle) {
  const fn = ast.operator === '^' ? 'exp' : ast.name;
  if (!['exp', 'abs', 'log', 'ln'].includes(fn)) return null;
  const base = ast.operator === '^' ? tryGetScientificAstConstant(ast.left, angle) : Math.E;
  if (!Number.isFinite(base) || base <= 0 || base === 1) return null;
  const coefficients = graphQuadratic(ast.argument ?? ast.right, angle);
  if (!coefficients?.[2] || !coefficients.every(Number.isFinite)) return null;
  const [c, b, a] = coefficients;
  const center = -b / (2 * a);
  const vertex = c + b * center / 2;
  const result = {
    parity: b ? GRAPH_ANALYSIS_STRINGS.parityNeither : GRAPH_ANALYSIS_STRINGS.parityEven,
    y0: evaluateGraphAnalysisValue(expression, 0, angle)
  };
  let increasing = true;
  let level;
  const roots = value => graphQuadraticRoots([c - value, b, a]);
  const equality = x => formatGraphEquality('x', x);
  const f = formatGraphAnalysisNumber;
  const point = formatGraphPoint;
  const symmetricBends = (radius, y) => [point(center - radius, y), point(center + radius, y)];
  if (fn === 'abs') {
    const zeros = roots(0);
    level = Math.abs(vertex);
    result.roots = zeros.map(equality);
    if (zeros.length === 2) {
      const cuts = ['-∞', f(zeros[0]), f(center), f(zeros[1]), '∞'];
      return exactGraphResult(expression, {
        ...result, range: 'y ∈ [0, ∞)', minima: zeros.map(x => point(x, 0)), maxima: [point(center, level)],
        rows: cuts.slice(1).map((end, i) => graphDirection(i % 2 !== 0, `(${cuts[i]}, ${end})`))
      });
    }
  } else if (fn === 'exp') {
    const scale = a * Math.log(base);
    level = base ** vertex;
    if (!Number.isFinite(level) || !level) return null;
    increasing = scale > 0;
    if (!increasing) {
      result.range = `y ∈ (0, ${f(level)}]`;
      result.limits = ['y = 0'];
      result.bends = symmetricBends(Math.sqrt(-0.5 / scale), level * Math.exp(-0.5));
    }
  } else {
    if (a <= 0 || vertex <= 0) return null;
    const log = fn === 'log' ? Math.log10 : Math.log;
    level = log(vertex);
    result.roots = roots(1).map(equality);
    result.bends = symmetricBends(Math.sqrt(vertex / a), log(2 * vertex));
  }
  return exactGraphResult(expression, {
    range: `y ∈ [${f(level)}, ∞)`, ...result,
    [increasing ? 'minima' : 'maxima']: [point(center, level)],
    rows: [graphDirection(!increasing, `(-∞, ${f(center)})`), graphDirection(increasing, `(${f(center)}, ∞)`)]
  });
}

function buildExactElementaryGraphAnalysis(expression, ast, angle) {
  const strings = GRAPH_ANALYSIS_STRINGS;
  if (expression === 'log(x)' || expression === 'ln(x)') {
    return exactGraphResult(expression, {
      domain: 'x ∈ (0, ∞)', range: 'y ∈ ℝ', roots: ['x = 1'], poles: ['x = 0'],
      parity: strings.parityUnknown, rows: [graphDirection(true, '(0, ∞)')]
    });
  }
  if (ast?.type === 'call' && ast.argument.type === 'variable' && ['floor', 'ceil'].includes(ast.name)) {
    return exactGraphResult(expression, {
      range: 'y ∈ ℤ', roots: [ast.name === 'floor' ? 'x ∈ [0, 1)' : 'x ∈ (-1, 0]'],
      y0: 0, rows: [graphDirection(true)]
    });
  }
  if (!ast) return null;
  const composed = buildQuadraticComposition(expression, ast, angle);
  if (composed) return composed;
  if (ast.type !== 'binary' && ast.name !== 'exp') return null;
  if (ast.operator === '^' && ast.left.type === 'variable' && ast.right.type === 'number' &&
      Number.isSafeInteger(ast.right.value) && ast.right.value >= 2) {
    const odd = ast.right.value % 2 !== 0;
    return exactGraphResult(expression, {
      range: odd ? 'y ∈ ℝ' : 'y ∈ [0, ∞)', roots: ['x = 0'], y0: 0,
      minima: odd ? [] : ['(0, 0)'], bends: odd ? ['(0, 0)'] : [],
      parity: odd ? strings.parityOdd : strings.parityEven,
      rows: odd ? [graphDirection(true)] : [graphDirection(false, '(-∞, 0)'), graphDirection(true, '(0, ∞)')]
    });
  }
  const linear = extractScientificLinearTerm(ast, angle);
  if (linear?.slope === 0 && Number.isFinite(linear.intercept)) {
    return constantGraphResult(expression, linear.intercept);
  }

  // A finite sample of a positive exponential can round to zero, but
  // neither the exponential nor its reciprocal has a real root.
  const exponential = graphExponential(ast, angle);
  if (exponential) {
    const y0 = exponential.base ** exponential.intercept;
    if (!Number.isFinite(y0) || y0 === 0) return null;
    return exactGraphResult(expression, {
      range: 'y ∈ (0, ∞)', y0, limits: [exponential.increasing ? 'y = 0 as x → −∞' : 'y = 0 as x → ∞'],
      rows: [graphDirection(exponential.increasing)]
    });
  }

  if (ast.operator !== '/') return null;
  const rational = buildRationalGraphAnalysis(expression, ast, angle) ?? buildCubicRatioAnalysis(expression, ast, angle);
  if (rational) return rational;
  const numerator = tryGetScientificAstConstant(ast.left, angle);
  if (!Number.isFinite(numerator) || !numerator) return null;
  // For a / (b + r^(mx+c)), the inflection occurs when r^(mx+c) = b.
  if (numerator > 0 && ast.right.type === 'binary' && ast.right.operator === '+') {
    const b = tryGetScientificAstConstant(ast.right.left, angle);
    const power = graphExponential(ast.right.right, angle);
    if (!power || !Number.isFinite(b) || b <= 0) return null;
    const upper = numerator / b;
    const center = (Math.log(b) / Math.log(power.base) - power.intercept) / power.slope;
    const y0 = numerator / (b + power.base ** power.intercept);
    if (![upper, center, y0].every(Number.isFinite) || upper === 0) return null;
    const top = formatGraphEquality('y', upper);
    const [left, right] = power.increasing ? [top, 'y = 0'] : ['y = 0', top];
    return exactGraphResult(expression, {
      range: `y ∈ (0, ${formatGraphAnalysisNumber(upper)})`, y0, bends: [formatGraphPoint(center, upper / 2)],
      limits: [left + ' as x → −∞', right + ' as x → ∞'], rows: [graphDirection(!power.increasing)]
    });
  }
  return null;
}

// Solve a f(mx + b) + c before sampling. An endpoint or a cusp can fall
// between two samples or outside the visible part of the curve.
function buildTransformedElementaryAnalysis(expression, family, angle) {
  const { func, amplitude, offset, linear: { slope, intercept } } = family;
  const target = -offset / amplitude;
  const solve = argument => (argument - intercept) / slope;
  const y0 = evaluateGraphAnalysisValue(expression, 0, angle);
  const boundary = solve(0);
  if (![target, boundary].every(Number.isFinite)) return null;
  const at = formatGraphAnalysisNumber(boundary);
  const base = formatGraphAnalysisNumber(offset);
  const positive = amplitude > 0;
  const rising = positive === (slope > 0);
  const equality = value => formatGraphEquality('x', value);
  if (func === 'exp') {
    const root = target > 0 ? solve(Math.log(target) / Math.log(family.base)) : null;
    if (root !== null && !Number.isFinite(root)) return null;
    const side = (slope > 0) === (family.base > 1) ? '−∞' : '∞';
    return exactGraphResult(expression, {
      range: positive ? `y ∈ (${base}, ∞)` : `y ∈ (-∞, ${base})`,
      roots: root === null ? [] : [equality(root)], y0,
      limits: [formatGraphEquality('y', offset) + ' as x → ' + side],
      rows: [graphDirection(rising === (family.base > 1))]
    });
  }
  if (func === 'ln' || func === 'log') {
    const argument = func === 'ln' ? Math.exp(target) : 10 ** target;
    const root = solve(argument);
    if (!argument || !Number.isFinite(root) || root === boundary) return null;
    const interval = slope > 0 ? `(${at}, ∞)` : `(-∞, ${at})`;
    return exactGraphResult(expression, {
      domain: 'x ∈ ' + interval, range: 'y ∈ ℝ', roots: [equality(root)], y0,
      poles: [equality(boundary)], rows: [graphDirection(rising, interval)]
    });
  }
  if (func === 'reciprocal') {
    const intervals = [`(-∞, ${at})`, `(${at}, ∞)`];
    return exactGraphResult(expression, {
      domain: 'x ∈ ' + intervals.join(' ∪ '), range: `y ∈ (-∞, ${base}) ∪ (${base}, ∞)`,
      roots: target ? [equality(solve(1 / target))] : [], y0, poles: [equality(boundary)],
      limits: [formatGraphEquality('y', offset)],
      parity: !intercept && !offset ? GRAPH_ANALYSIS_STRINGS.parityOdd : GRAPH_ANALYSIS_STRINGS.parityNeither,
      rows: intervals.map(interval => graphDirection(!rising, interval))
    });
  }
  if (func === 'power') {
    const odd = family.base % 2 !== 0;
    const delta = Math.abs(target) ** (1 / family.base);
    const step = Math.sign(slope) * delta;
    const roots = odd ? [solve(Math.sign(target) * delta)]
      : target < 0 ? [] : target === 0 ? [boundary] : [solve(-step), solve(step)];
    const point = formatGraphPoint(boundary, offset);
    const strings = GRAPH_ANALYSIS_STRINGS;
    return exactGraphResult(expression, {
      range: odd ? 'y ∈ ℝ' : positive ? `y ∈ [${base}, ∞)` : `y ∈ (-∞, ${base}]`,
      roots: roots.map(equality), y0, minima: !odd && positive ? [point] : [], maxima: !odd && !positive ? [point] : [],
      bends: odd ? [point] : [],
      parity: intercept || (odd && offset) ? strings.parityNeither : odd ? strings.parityOdd : strings.parityEven,
      rows: odd ? [graphDirection(rising)] : [graphDirection(!positive, `(-∞, ${at})`), graphDirection(positive, `(${at}, ∞)`)]
    });
  }
  const absolute = func === 'abs';
  const interval = slope > 0 ? `[${at}, ∞)` : `(-∞, ${at}]`;
  const vertex = formatGraphPoint(boundary, offset);
  const roots = [];
  if (target >= 0) {
    if (absolute && target > 0) {
      const step = Math.sign(slope) * target;
      roots.push(solve(-step), solve(step));
    } else {
      roots.push(solve(absolute ? target : target * target));
    }
  }
  if (!roots.every(Number.isFinite)) return null;
  return exactGraphResult(expression, {
    domain: absolute ? 'x ∈ ℝ' : 'x ∈ ' + interval,
    range: positive ? `y ∈ [${base}, ∞)` : `y ∈ (-∞, ${base}]`,
    roots: roots.map(equality), y0, minima: positive ? [vertex] : [], maxima: positive ? [] : [vertex],
    parity: absolute && !intercept ? GRAPH_ANALYSIS_STRINGS.parityEven : GRAPH_ANALYSIS_STRINGS.parityNeither,
    rows: absolute
      ? [graphDirection(!positive, `(-∞, ${at})`), graphDirection(positive, `(${at}, ∞)`)]
      : [graphDirection(rising, interval)]
  });
}

// Map the principal interval back to x, including both endpoints. A
// narrow domain such as acos(2x) may contain too few samples to analyse.
function buildInverseAndHyperbolicAnalysis(expression, family, angle) {
  const { func, amplitude, offset, linear: { slope, intercept } } = family;
  const solve = v => (v - intercept) / slope;
  const value = v => amplitude * v + offset;
  const target = -offset / amplitude;
  const equality = x => formatGraphEquality('x', x);
  const f = formatGraphAnalysisNumber;
  const center = solve(0);
  const y0 = evaluateGraphAnalysisValue(expression, 0, angle);
  const strings = GRAPH_ANALYSIS_STRINGS;
  const rising = amplitude * slope > 0;
  const parity = !intercept && !offset ? strings.parityOdd : strings.parityNeither;
  const arc = func === 'asin' || func === 'acos';
  const quarter = radiansToAngle(Math.PI / 2, angle);
  if (arc) {
    const cos = func === 'acos';
    const low = cos ? 0 : -quarter;
    const high = cos ? 2 * quarter : quarter;
    const left = solve(-Math.sign(slope));
    const right = solve(Math.sign(slope));
    const interval = `[${f(left)}, ${f(right)}]`;
    const [min, max] = [value(low), value(high)].sort((a, b) => a - b);
    const up = rising !== cos;
    const root = (cos ? Math.cos : Math.sin)(angleToRadians(target, angle));
    return exactGraphResult(expression, {
      domain: 'x ∈ ' + interval, range: `y ∈ [${f(min)}, ${f(max)}]`, y0,
      roots: target >= low && target <= high ? [equality(solve(root))] : [],
      minima: [formatGraphPoint(up ? left : right, min)], maxima: [formatGraphPoint(up ? right : left, max)],
      bends: [formatGraphPoint(center, value(cos ? quarter : 0))],
      parity: !intercept && !value(cos ? quarter : 0) ? strings.parityOdd : strings.parityNeither,
      rows: [graphDirection(up, interval)]
    });
  }
  if (func === 'cosh') {
    const v = value(1);
    const positive = amplitude > 0;
    const distance = Math.acosh(target) * Math.sign(slope);
    return exactGraphResult(expression, {
      range: positive ? `y ∈ [${f(v)}, ∞)` : `y ∈ (-∞, ${f(v)}]`, y0,
      roots: target < 1 ? [] : target === 1 ? [equality(center)] : [equality(solve(-distance)), equality(solve(distance))],
      [positive ? 'minima' : 'maxima']: [formatGraphPoint(center, v)],
      parity: intercept ? strings.parityNeither : strings.parityEven,
      rows: [graphDirection(!positive, `(-∞, ${f(center)})`), graphDirection(positive, `(${f(center)}, ∞)`)]
    });
  }
  const result = { y0, parity, bends: [formatGraphPoint(center, offset)], rows: [graphDirection(rising)] };
  if (func === 'sinh' || func === 'asinh') {
    const root = solve(func === 'sinh' ? Math.asinh(target) : Math.sinh(target));
    if (!Number.isFinite(root)) return null;
    return exactGraphResult(expression, { ...result, range: 'y ∈ ℝ', roots: [equality(root)] });
  }
  const extent = func === 'atan' ? quarter : 1;
  const [min, max] = [value(-extent), value(extent)].sort((a, b) => a - b);
  const root = func === 'atan' ? Math.tan(angleToRadians(target, angle)) : Math.atanh(target);
  return exactGraphResult(expression, {
    ...result, range: `y ∈ (${f(min)}, ${f(max)})`, roots: Math.abs(target) < extent ? [equality(solve(root))] : [],
    limits: [formatGraphEquality('y', rising ? min : max) + ' as x → −∞',
      formatGraphEquality('y', rising ? max : min) + ' as x → ∞']
  });
}

const GRAPH_INVERSE_HYPERBOLIC = ['asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh'];

function buildTransformedGraphAnalysis(expression, ast, angle) {
  const family = extractGraphFamily(ast, angle);
  if (family && family.amplitude === 0 && ['sin', 'cos'].includes(family.func) && Number.isFinite(family.offset)) {
    return constantGraphResult(expression, family.offset);
  }
  if (!family || !Number.isFinite(family.amplitude) || !Number.isFinite(family.offset) ||
      Math.abs(family.amplitude) <= 1e-10) return null;
  if (GRAPH_INVERSE_HYPERBOLIC.includes(family.func)) {
    return buildInverseAndHyperbolicAnalysis(expression, family, angle);
  }
  if (['sqrt', 'abs', 'log', 'ln', 'exp', 'power', 'reciprocal'].includes(family.func)) {
    return buildTransformedElementaryAnalysis(expression, family, angle);
  }
  const units = getGraphTrigUnits(angle);
  const amplitude = Math.abs(family.amplitude);
  const yIntercept = evaluateGraphAnalysisValue(expression, 0, angle);
  const parity = detectExactGraphTrigParity(family, units);
  if (family.transform && family.offset) return null;
  if (family.transform === 'absolute' || family.transform === 'square') {
    return buildFoldedWaveAnalysis(expression, family, angle, units, yIntercept);
  }
  if (family.func === 'sin' || family.func === 'cos') {
    return buildBoundedWaveAnalysis(expression, family, angle, units, parity, yIntercept);
  }
  if (family.func === 'tan' || family.func === 'cot') {
    const tangent = family.func === 'tan';
    const solve = offset => offset
      ? formatExactTrigSolvedFamily(offset, units.halfFamily, family, angle)
      : formatExactTrigSolvedFamily(units.halfFamily, family, angle);
    const center = tangent ? 0 : units.quarterValue;
    const root = radiansToAngle(Math.atan(-family.offset / family.amplitude), angle);
    const pole = solve(tangent ? units.quarterValue : 0);
    return exactGraphResult(expression, {
      domain: 'x ≠ ' + pole, range: 'y ∈ ℝ', roots: [solve(tangent ? root : center - root)],
      y0: yIntercept, bends: [formatExactTrigPoint(center || null, units.halfFamily, family, angle, family.offset)],
      poles: [pole], parity, period: 'T = ' + formatExactTrigPeriod(units.halfValue, family, angle),
      rows: tangent ? buildExactTanMonotonicityRows(family, units, angle)
        : buildExactCotMonotonicityRows(family, units, angle)
    });
  }
  if (family.offset !== 0) return null;

  if (family.func === 'sec') {
    return buildExactTransformedReciprocalTrigonometricAnalysis(expression, family, units, angle, {
      domain: formatExactTrigSolvedFamily(units.quarterValue, units.halfFamily, family, angle),
      minima: formatExactTrigPoint(family.amplitude > 0 ? null : units.halfValue, units.fullFamily, family, angle, amplitude),
      maxima: formatExactTrigPoint(family.amplitude > 0 ? units.halfValue : null, units.fullFamily, family, angle, -amplitude),
      parity,
      period: formatExactTrigPeriod(units.fullValue, family, angle)
    });
  }

  if (family.func === 'csc') {
    return buildExactTransformedReciprocalTrigonometricAnalysis(expression, family, units, angle, {
      domain: formatExactTrigSolvedFamily(units.halfFamily, family, angle),
      minima: formatExactTrigPoint(family.amplitude > 0 ? units.quarterValue : units.threeQuarterValue, units.fullFamily, family, angle, amplitude),
      maxima: formatExactTrigPoint(family.amplitude > 0 ? units.threeQuarterValue : units.quarterValue, units.fullFamily, family, angle, -amplitude),
      parity,
      period: formatExactTrigPeriod(units.fullValue, family, angle)
    });
  }

  return null;
}

function buildExactTransformedReciprocalTrigonometricAnalysis(expression, family, units, angle, config) {
  const amplitude = Math.abs(family.amplitude);
  const yIntercept = evaluateGraphAnalysisValue(expression, 0, angle);

  return {
    expressionDisplay: formatExpressionText(expression),
    error: null,
    items: [
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.domain, values: [`x ≠ ${config.domain}`] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.range, values: [`y ∈ (-∞, ${formatGraphAnalysisNumber(-amplitude)}] ∪ [${formatGraphAnalysisNumber(amplitude)}, ∞)`] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.xIntercept, values: [GRAPH_ANALYSIS_STRINGS.xInterceptNone] },
      { kind: Number.isFinite(yIntercept) ? 'math' : 'text', title: GRAPH_ANALYSIS_STRINGS.yIntercept, values: Number.isFinite(yIntercept) ? [formatGraphEquality('y', yIntercept)] : [GRAPH_ANALYSIS_STRINGS.yInterceptNone] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.minima, values: [config.minima] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.maxima, values: [config.maxima] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.inflectionPoints, values: [GRAPH_ANALYSIS_STRINGS.featureTooComplexPlural] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.verticalAsymptotes, values: [config.domain] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.horizontalAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.horizontalAsymptotesNone] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.obliqueAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.obliqueAsymptotesNone] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.parity, values: [config.parity] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.period, values: [`T = ${config.period}`] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.monotonicity, values: [GRAPH_ANALYSIS_STRINGS.featureTooComplexPlural] }
    ]
  };
}

// Keep offsets through scaling and reduce compatible sinusoids to one
// phase and amplitude before deriving periods, intercepts and extrema.
function extractGraphFamily(node, angle) {
  if (!node) return null;
  const exponential = graphExponential(node, angle);
  if (exponential) {
    return { func: 'exp', base: exponential.base, amplitude: 1, offset: 0, linear: exponential };
  }
  if (node.type === 'call' && node.name === 'abs' && node.argument.type === 'call') {
    const term = extractGraphFamily(node.argument, angle);
    if (term && !term.transform && !term.offset && ['sin', 'cos', 'tan', 'cot'].includes(term.func)) {
      return { ...term, transform: 'absolute', amplitude: Math.abs(term.amplitude) };
    }
  }
  if (node.type === 'call' && ['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'sqrt', 'abs', 'log', 'ln', ...GRAPH_INVERSE_HYPERBOLIC].includes(node.name)) {
    const linear = extractScientificLinearTerm(node.argument, angle);
    if (!linear || !Number.isFinite(linear.slope) || !Number.isFinite(linear.intercept) || Math.abs(linear.slope) <= 1e-10) return null;
    return { func: node.name, amplitude: 1, offset: 0, linear };
  }
  if (node.type === 'unary') {
    const term = extractGraphFamily(node.argument, angle);
    return term && node.operator === '-' ? { ...term, amplitude: -term.amplitude, offset: -term.offset } : term;
  }
  if (node.type !== 'binary') return null;
  const leftValue = tryGetScientificAstConstant(node.left, angle);
  const rightValue = tryGetScientificAstConstant(node.right, angle);
  const left = Number.isFinite(leftValue) ? null : extractGraphFamily(node.left, angle);
  const right = Number.isFinite(rightValue) ? null : extractGraphFamily(node.right, angle);
  if (node.operator === '^' && Number.isSafeInteger(rightValue) && rightValue >= 2) {
    const linear = extractScientificLinearTerm(node.left, angle);
    if (linear?.slope && Number.isFinite(linear.slope) && Number.isFinite(linear.intercept)) {
      return { func: 'power', base: rightValue, amplitude: 1, offset: 0, linear };
    }
  }
  if (node.operator === '/' && Number.isFinite(leftValue) && leftValue) {
    const linear = extractScientificLinearTerm(node.right, angle);
    if (linear?.slope) return { func: 'reciprocal', amplitude: leftValue, offset: 0, linear };
  }
  if (!left && !right) return null;

  if (node.operator === '^' && !left?.transform && left?.offset === 0) {
    if (rightValue === 3 && ['sin', 'cos'].includes(left.func)) {
      return { ...left, transform: 'cube', amplitude: left.amplitude ** 3 };
    }
    if (rightValue === 2 && ['tan', 'cot'].includes(left.func)) {
      return { ...left, transform: 'square', amplitude: left.amplitude ** 2 };
    }
  }
  if ((left?.transform || right?.transform) && !(node.operator === '*' && (!left || !right)) &&
      !(node.operator === '/' && Number.isFinite(rightValue))) return null;
  if (node.operator === '/' && Number.isFinite(leftValue) && leftValue && right?.offset === 0 &&
      right.amplitude && ['sin', 'cos'].includes(right.func)) {
    return { ...right, func: right.func === 'sin' ? 'csc' : 'sec', amplitude: leftValue / right.amplitude };
  }
  // Apply double-angle identities only when both arguments match.
  if (node.operator === '*' && left?.offset === 0 && right?.offset === 0 &&
      left.linear.slope === right.linear.slope && left.linear.intercept === right.linear.intercept &&
      [left.func, right.func].every(fn => ['sin', 'cos'].includes(fn))) {
    const half = left.amplitude * right.amplitude / 2;
    const linear = { slope: 2 * left.linear.slope, intercept: 2 * left.linear.intercept };
    if (left.func !== right.func) return { func: 'sin', amplitude: half, offset: 0, linear };
    return { func: 'cos', amplitude: left.func === 'sin' ? -half : half, offset: half, linear };
  }
  if (node.operator === '*' || node.operator === '/') {
    if (node.operator === '/' && !left) return null;
    const factor = node.operator === '/' ? 1 / rightValue : left ? rightValue : leftValue;
    if (!Number.isFinite(factor) || !factor) return null;
    const term = left ?? right;
    return { ...term, amplitude: term.amplitude * factor, offset: term.offset * factor };
  }
  if (node.operator === '^' && rightValue === 2 && left?.offset === 0 && ['sin', 'cos'].includes(left.func)) {
    const half = (left.amplitude ** 2) / 2;
    return {
      func: 'cos', amplitude: left.func === 'sin' ? -half : half, offset: half,
      linear: { slope: 2 * left.linear.slope, intercept: 2 * left.linear.intercept }
    };
  }
  if (!['+', '-'].includes(node.operator)) return null;
  const sign = node.operator === '+' ? 1 : -1;
  const a = left ? left.offset : leftValue;
  const b = right ? right.offset : rightValue;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const offset = a + sign * b;
  if (!left) return { ...right, amplitude: sign * right.amplitude, offset };
  if (!right) return { ...left, offset };
  if (left.base !== right.base || left.linear.slope !== right.linear.slope || left.linear.intercept !== right.linear.intercept) return null;
  if (left.func === right.func) return { ...left, amplitude: left.amplitude + sign * right.amplitude, offset };
  if (![left.func, right.func].every(fn => ['sin', 'cos'].includes(fn))) return null;
  const sine = left.func === 'sin' ? left.amplitude : sign * right.amplitude;
  const cosine = left.func === 'cos' ? left.amplitude : sign * right.amplitude;
  if (!sine || !cosine) return null;
  const phase = radiansToAngle(Math.atan(cosine / sine), angle);
  return {
    func: 'sin', amplitude: Math.sign(sine) * Math.hypot(sine, cosine), offset,
    linear: { slope: left.linear.slope, intercept: left.linear.intercept + phase },
    mixed: left.linear.intercept === 0
  };
}

// Absolute values fold the negative half-wave. A squared tangent has
// the same zeroes and poles as tangent, with a turn at each zero.
function buildFoldedWaveAnalysis(expression, family, angle, units, y0) {
  const { func, amplitude } = family;
  const cosine = func === 'cos' || func === 'cot';
  const bounded = func === 'sin' || func === 'cos';
  const positive = amplitude > 0;
  const q = units.quarterValue;
  const solve = x => x ? formatExactTrigSolvedFamily(x, units.halfFamily, family, angle)
    : formatExactTrigSolvedFamily(units.halfFamily, family, angle);
  const zero = solve(cosine ? q : 0);
  const other = solve(cosine ? 0 : q);
  const min = Math.min(0, amplitude);
  const max = Math.max(0, amplitude);
  const turns = family.linear.intercept / q;
  const row = (a, b, up) => createExactTrigIntervalRow(a, b, units.halfFamily, family, angle,
    up === (amplitude * family.linear.slope > 0) ? GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing
      : GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing);
  const low = ['(' + zero + ', 0)'];
  const high = bounded ? ['(' + other + ', ' + formatGraphAnalysisNumber(amplitude) + ')'] : [];
  return exactGraphResult(expression, {
    domain: bounded ? 'x ∈ ℝ' : 'x ≠ ' + other,
    range: bounded ? formatExactTrigBoundedRange(min, max) : positive ? 'y ∈ [0, ∞)' : 'y ∈ (-∞, 0]',
    roots: [zero], y0, poles: bounded ? [] : [other], minima: positive ? low : high, maxima: positive ? high : low,
    parity: Math.abs(turns - Math.round(turns)) < 1e-8 ? GRAPH_ANALYSIS_STRINGS.parityEven : GRAPH_ANALYSIS_STRINGS.parityNeither,
    period: 'T = ' + formatExactTrigPeriod(units.halfValue, family, angle),
    rows: [row(0, q, !cosine), row(q, units.halfValue, cosine)]
  });
}

function buildBoundedWaveAnalysis(expression, family, angle, units, parity, y0) {
  const sine = family.func === 'sin';
  const { offset, amplitude } = family;
  const max = offset + Math.abs(amplitude);
  const min = offset - Math.abs(amplitude);
  const crest = sine ? units.quarterValue : null;
  const trough = sine ? units.threeQuarterValue : units.halfValue;
  const solved = value => value == null
    ? formatExactTrigSolvedFamily(units.fullFamily, family, angle)
    : formatExactTrigSolvedFamily(value, units.fullFamily, family, angle);
  const center = sine ? null : units.quarterValue;
  const roots = [];
  const ratio = -offset / amplitude;
  if (offset === 0) {
    roots.push(sine ? formatExactTrigSolvedFamily(units.halfFamily, family, angle)
      : formatExactTrigSolvedFamily(center, units.halfFamily, family, angle));
  } else if (Math.abs(ratio) === 1) {
    roots.push(solved(ratio > 0 ? crest : trough));
  } else if (Math.abs(ratio) < 1) {
    const first = radiansToAngle(sine ? Math.asin(ratio) : Math.acos(ratio), angle);
    roots.push(solved(first), solved(sine ? units.halfValue - first : -first));
  }
  const bends = [formatExactTrigPoint(center, units.halfFamily, family, angle, offset)];
  if (family.transform === 'cube') {
    // (sin³ t)'' = 3 sin t (2 - 3 sin² t), and similarly for cos³.
    const u = Math.sqrt(2 / 3);
    const first = radiansToAngle(sine ? Math.asin(u) : Math.acos(u), angle);
    const second = sine ? units.halfValue - first : -first;
    for (const x of [first, second]) {
      bends.push(formatExactTrigPoint(x, units.fullFamily, family, angle, amplitude * u ** 3),
        formatExactTrigPoint(x + units.halfValue, units.fullFamily, family, angle, -amplitude * u ** 3));
    }
  }
  return exactGraphResult(expression, {
    range: formatExactTrigBoundedRange(min, max), roots, y0,
    minima: [formatExactTrigPoint(amplitude > 0 ? trough : crest, units.fullFamily, family, angle, min)],
    maxima: [formatExactTrigPoint(amplitude > 0 ? crest : trough, units.fullFamily, family, angle, max)],
    bends, parity, period: 'T = ' + formatExactTrigPeriod(units.fullValue, family, angle),
    rows: sine ? buildExactSinMonotonicityRows(family, units, angle) : buildExactCosMonotonicityRows(family, units, angle)
  });
}

function extractScientificLinearTerm(node, angle) {
  if (!node) {
    return null;
  }

  if (node.type === 'variable') {
    return { slope: 1, intercept: 0 };
  }

  const constantValue = tryGetScientificAstConstant(node, angle);
  if (Number.isFinite(constantValue)) {
    return { slope: 0, intercept: constantValue };
  }

  if (node.type === 'unary' && (node.operator === '+' || node.operator === '-')) {
    const inner = extractScientificLinearTerm(node.argument, angle);
    if (!inner) {
      return null;
    }

    return node.operator === '-'
      ? { slope: -inner.slope, intercept: -inner.intercept }
      : inner;
  }

  if (node.type === 'binary' && (node.operator === '+' || node.operator === '-')) {
    const left = extractScientificLinearTerm(node.left, angle);
    const right = extractScientificLinearTerm(node.right, angle);
    if (!left || !right) {
      return null;
    }

    return node.operator === '+'
      ? { slope: left.slope + right.slope, intercept: left.intercept + right.intercept }
      : { slope: left.slope - right.slope, intercept: left.intercept - right.intercept };
  }

  if (node.type === 'binary' && node.operator === '*') {
    const leftConstant = tryGetScientificAstConstant(node.left, angle);
    const rightConstant = tryGetScientificAstConstant(node.right, angle);

    if (Number.isFinite(leftConstant)) {
      const right = extractScientificLinearTerm(node.right, angle);
      return right ? { slope: leftConstant * right.slope, intercept: leftConstant * right.intercept } : null;
    }

    if (Number.isFinite(rightConstant)) {
      const left = extractScientificLinearTerm(node.left, angle);
      return left ? { slope: rightConstant * left.slope, intercept: rightConstant * left.intercept } : null;
    }
  }

  if (node.type === 'binary' && node.operator === '/') {
    const denominator = tryGetScientificAstConstant(node.right, angle);
    if (Number.isFinite(denominator) && Math.abs(denominator) > 1e-10) {
      const numerator = extractScientificLinearTerm(node.left, angle);
      return numerator ? { slope: numerator.slope / denominator, intercept: numerator.intercept / denominator } : null;
    }
  }

  return null;
}

function tryGetScientificAstConstant(node, angle) {
  if (!node) {
    return null;
  }

  if (node.type === 'number') {
    return node.value;
  }

  if (node.type === 'constant') {
    return node.name === 'pi' ? Math.PI : node.name === 'e' ? Math.E : null;
  }

  if (node.type === 'unary' && (node.operator === '+' || node.operator === '-')) {
    const value = tryGetScientificAstConstant(node.argument, angle);
    return Number.isFinite(value) ? (node.operator === '-' ? -value : value) : null;
  }

  if (node.type === 'binary') {
    const left = tryGetScientificAstConstant(node.left, angle);
    const right = tryGetScientificAstConstant(node.right, angle);
    if (!Number.isFinite(left) || !Number.isFinite(right)) {
      return null;
    }

    if (node.operator === '+') return left + right;
    if (node.operator === '-') return left - right;
    if (node.operator === '*') return left * right;
    if (node.operator === '/') return Math.abs(right) <= 1e-10 ? null : left / right;
    if (node.operator === '^') return left ** right;
  }

  if (node.type === 'call') {
    const argument = tryGetScientificAstConstant(node.argument, angle);
    if (!Number.isFinite(argument)) {
      return null;
    }

    try {
      const value = scientificFunction(node.name, argument, angle);
      return Number.isFinite(value) ? value : null;
    } catch {
      return null;
    }
  }

  return null;
}

function parseScientificExpressionAst(expression) {
  const tokens = tokenize(expression);
  let index = 0;

  function peek() {
    return tokens[index];
  }

  function consume(expected) {
    const token = tokens[index];
    if (expected && token?.value !== expected) {
      throw new Error('Invalid input');
    }
    index += 1;
    return token;
  }

  function parseExpression() {
    let node = parseTerm();
    while (peek() && ['+', '-'].includes(peek().value)) {
      const operator = consume().value;
      node = { type: 'binary', operator, left: node, right: parseTerm() };
    }
    return node;
  }

  function parseTerm() {
    let node = parseRoot();
    while (peek() && ['*', '/', 'mod'].includes(peek().value)) {
      const operator = consume().value;
      node = { type: 'binary', operator, left: node, right: parseRoot() };
    }
    return node;
  }

  function parseRoot() {
    let node = parseUnary();
    while (peek() && ['root', 'logbase'].includes(peek().value)) {
      const operator = consume().value;
      node = { type: 'binary', operator, left: node, right: parseUnary() };
    }
    return node;
  }

  function parseUnary() {
    if (peek()?.value === '+' || peek()?.value === '-') {
      const operator = consume().value;
      return { type: 'unary', operator, argument: parseUnary() };
    }

    // Use the evaluator's precedence. Powers bind inside a leading
    // minus, and their right operand can itself be a signed power.
    const left = parsePrimary();
    if (peek()?.value !== '^') return left;
    consume('^');
    return { type: 'binary', operator: '^', left, right: parseUnary() };
  }

  function parsePrimary() {
    const token = peek();
    if (!token) {
      throw new Error('Invalid input');
    }

    if (token.type === 'number') {
      consume();
      return { type: 'number', value: Number(token.value) };
    }

    if (token.type === 'identifier') {
      consume();
      if (token.value === 'pi' || token.value === 'e') {
        return { type: 'constant', name: token.value };
      }
      if (token.value === 'x') {
        return { type: 'variable', name: 'x' };
      }
      if (peek()?.value === '(') {
        consume('(');
        const argument = parseExpression();
        consume(')');
        return { type: 'call', name: token.value, argument };
      }
      throw new Error('Invalid input');
    }

    if (token.value === '(') {
      consume('(');
      const node = parseExpression();
      consume(')');
      return node;
    }

    throw new Error('Invalid input');
  }

  const ast = parseExpression();
  if (index < tokens.length) {
    throw new Error('Invalid input');
  }

  return ast;
}

function detectExactGraphTrigParity(family, units) {
  if (family.mixed) return GRAPH_ANALYSIS_STRINGS.parityNeither;
  const halfTurns = family.linear.intercept / units.halfValue;
  const isHalfTurnShift = Number.isFinite(halfTurns) && Math.abs(halfTurns - Math.round(halfTurns)) <= 1e-8;
  if (!isHalfTurnShift) {
    return GRAPH_ANALYSIS_STRINGS.parityUnknown;
  }

  if (['sin', 'tan', 'cot', 'csc'].includes(family.func)) {
    return family.offset ? GRAPH_ANALYSIS_STRINGS.parityNeither : GRAPH_ANALYSIS_STRINGS.parityOdd;
  }

  if (['cos', 'sec'].includes(family.func)) {
    return GRAPH_ANALYSIS_STRINGS.parityEven;
  }

  return GRAPH_ANALYSIS_STRINGS.parityUnknown;
}

function buildExactSinMonotonicityRows(family, units, angle) {
  const rows = [
    createExactTrigIntervalRow(-units.quarterValue, units.quarterValue, units.fullFamily, family, angle, GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing),
    createExactTrigIntervalRow(units.quarterValue, units.threeQuarterValue, units.fullFamily, family, angle, GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing)
  ];

  return family.amplitude * family.linear.slope > 0 ? rows : rows.map((row) => ({ ...row, direction: row.direction === GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing ? GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing : GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing }));
}

function buildExactCosMonotonicityRows(family, units, angle) {
  const rows = [
    createExactTrigIntervalRow(0, units.halfValue, units.fullFamily, family, angle, GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing),
    createExactTrigIntervalRow(units.halfValue, units.fullValue, units.fullFamily, family, angle, GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing)
  ];

  return family.amplitude * family.linear.slope > 0 ? rows : rows.map((row) => ({ ...row, direction: row.direction === GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing ? GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing : GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing }));
}

function buildExactTanMonotonicityRows(family, units, angle) {
  return [createExactTrigIntervalRow(-units.quarterValue, units.quarterValue, units.halfFamily, family, angle, family.amplitude * family.linear.slope > 0 ? GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing : GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing)];
}

function buildExactCotMonotonicityRows(family, units, angle) {
  return [createExactTrigIntervalRow(0, units.halfValue, units.halfFamily, family, angle, family.amplitude * family.linear.slope > 0 ? GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing : GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing)];
}

function createExactTrigIntervalRow(startValue, endValue, repeatFamily, family, angle, direction) {
  const start = solveExactTrigTarget(startValue, formatExactTrigRepeatedTarget(startValue, repeatFamily, family.angleUnits ?? getGraphTrigUnits(angle)), family, angle);
  const end = solveExactTrigTarget(endValue, formatExactTrigRepeatedTarget(endValue, repeatFamily, family.angleUnits ?? getGraphTrigUnits(angle)), family, angle);
  return {
    expression: start.numeric <= end.numeric
      ? formatGraphInterval(start.display, end.display, '(', ')', true)
      : formatGraphInterval(end.display, start.display, '(', ')', true),
    direction
  };
}

function solveExactTrigTarget(targetValue, targetDisplay, family, angle) {
  const numeric = (targetValue - family.linear.intercept) / family.linear.slope;
  return {
    numeric,
    display: formatExactTrigSolvedDisplay(targetDisplay, family, angle)
  };
}

function formatExactTrigPoint(offsetValue, repeatFamily, family, angle, yValue) {
  const xDisplay = offsetValue == null
    ? formatExactTrigSolvedFamily(repeatFamily, family, angle)
    : formatExactTrigSolvedFamily(offsetValue, repeatFamily, family, angle);
  return `(${xDisplay}, ${formatGraphAnalysisNumber(yValue)})`;
}

function formatExactTrigSolvedFamily(offsetOrFamily, maybeFamilyOrConfig, maybeAngleOrFamily, maybeAngle) {
  if (typeof offsetOrFamily === 'string') {
    return formatExactTrigSolvedDisplay(offsetOrFamily, maybeFamilyOrConfig, maybeAngleOrFamily);
  }

  return formatExactTrigSolvedDisplay(formatGraphPeriodicOffset(formatGraphAngleValue(offsetOrFamily, maybeAngle), maybeFamilyOrConfig), maybeAngleOrFamily, maybeAngle);
}

function formatExactTrigSolvedDisplay(targetDisplay, family, angle) {
  const slope = family.linear.slope;
  const phase = family.linear.intercept;
  const absoluteSlope = Math.abs(slope);
  let numerator = slope > 0
    ? formatExactTrigDifference(targetDisplay, phase, angle)
    : formatExactTrigDifference(formatGraphAngleValue(phase, angle), targetDisplay, angle, true);

  if (Math.abs(absoluteSlope - 1) <= 1e-10) {
    return numerator;
  }

  return `(${numerator})/${formatGraphAnalysisNumber(absoluteSlope)}`;
}

function formatExactTrigDifference(leftDisplay, rightValueOrDisplay, angle, rightIsDisplay = false) {
  if (rightIsDisplay) {
    if (!rightValueOrDisplay || rightValueOrDisplay === '0') {
      return leftDisplay;
    }
    return `${leftDisplay} − ${rightValueOrDisplay}`;
  }

  const rightValue = rightValueOrDisplay;
  if (!Number.isFinite(rightValue) || Math.abs(rightValue) <= 1e-10) {
    return leftDisplay;
  }

  const rightDisplay = formatGraphAngleValue(Math.abs(rightValue), angle);
  return `${leftDisplay} ${rightValue >= 0 ? '−' : '+'} ${rightDisplay}`;
}

function formatExactTrigRepeatedTarget(offsetValue, familyDisplay, units) {
  if (Math.abs(offsetValue) <= 1e-10) {
    return familyDisplay;
  }

  return formatGraphPeriodicOffset(formatGraphAngleValue(offsetValue, units.mode), familyDisplay);
}

function formatExactTrigBoundedRange(minValue, maxValue) {
  return `y ∈ [${formatGraphAnalysisNumber(minValue)}, ${formatGraphAnalysisNumber(maxValue)}]`;
}

function formatExactTrigPeriod(basePeriod, family, angle) {
  return formatGraphAngleValue(basePeriod / Math.abs(family.linear.slope), angle);
}

function buildExactBaseTrigonometricGraphAnalysis(expression, angle) {
  const units = getGraphTrigUnits(angle);

  if (expression === 'sin(x)') {
    return {
      expressionDisplay: formatExpressionText(expression),
      error: null,
      items: [
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.domain, values: ['x ∈ ℝ'] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.range, values: ['y ∈ [-1, 1]'] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.xIntercept, values: [`x = ${units.halfFamily}`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.yIntercept, values: ['y = 0'] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.minima, values: [`(${formatGraphPeriodicOffset(units.threeQuarter, units.fullFamily)}, -1)`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.maxima, values: [`(${formatGraphPeriodicOffset(units.quarter, units.fullFamily)}, 1)`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.inflectionPoints, values: [`(${units.halfFamily}, 0)`] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.verticalAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.verticalAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.horizontalAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.horizontalAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.obliqueAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.obliqueAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.parity, values: [GRAPH_ANALYSIS_STRINGS.parityOdd] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.period, values: [`T = ${units.full}`] },
        {
          kind: 'grid',
          title: GRAPH_ANALYSIS_STRINGS.monotonicity,
          rows: [
            { expression: `(${formatGraphPeriodicOffset(units.negativeQuarter, units.fullFamily)}, ${formatGraphPeriodicOffset(units.quarter, units.fullFamily)})`, direction: GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing },
            { expression: `(${formatGraphPeriodicOffset(units.quarter, units.fullFamily)}, ${formatGraphPeriodicOffset(units.threeQuarter, units.fullFamily)})`, direction: GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing }
          ]
        }
      ]
    };
  }

  if (expression === 'cos(x)') {
    return {
      expressionDisplay: formatExpressionText(expression),
      error: null,
      items: [
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.domain, values: ['x ∈ ℝ'] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.range, values: ['y ∈ [-1, 1]'] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.xIntercept, values: [`x = ${formatGraphPeriodicOffset(units.quarter, units.halfFamily)}`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.yIntercept, values: ['y = 1'] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.minima, values: [`(${formatGraphPeriodicOffset(units.half, units.fullFamily)}, -1)`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.maxima, values: [`(${units.fullFamily}, 1)`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.inflectionPoints, values: [`(${formatGraphPeriodicOffset(units.quarter, units.halfFamily)}, 0)`] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.verticalAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.verticalAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.horizontalAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.horizontalAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.obliqueAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.obliqueAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.parity, values: [GRAPH_ANALYSIS_STRINGS.parityEven] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.period, values: [`T = ${units.full}`] },
        {
          kind: 'grid',
          title: GRAPH_ANALYSIS_STRINGS.monotonicity,
          rows: [
            { expression: `(${units.fullFamily}, ${formatGraphPeriodicOffset(units.half, units.fullFamily)})`, direction: GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing },
            { expression: `(${formatGraphPeriodicOffset(units.half, units.fullFamily)}, ${formatGraphPeriodicOffset(units.full, units.fullFamily)})`, direction: GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing }
          ]
        }
      ]
    };
  }

  if (expression === 'tan(x)') {
    return {
      expressionDisplay: formatExpressionText(expression),
      error: null,
      items: [
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.domain, values: [`x ≠ ${formatGraphPeriodicOffset(units.quarter, units.halfFamily)}`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.range, values: ['y ∈ ℝ'] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.xIntercept, values: [`x = ${units.halfFamily}`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.yIntercept, values: ['y = 0'] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.minima, values: [GRAPH_ANALYSIS_STRINGS.minimaNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.maxima, values: [GRAPH_ANALYSIS_STRINGS.maximaNone] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.inflectionPoints, values: [`(${units.halfFamily}, 0)`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.verticalAsymptotes, values: [`x = ${formatGraphPeriodicOffset(units.quarter, units.halfFamily)}`] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.horizontalAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.horizontalAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.obliqueAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.obliqueAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.parity, values: [GRAPH_ANALYSIS_STRINGS.parityOdd] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.period, values: [`T = ${units.half}`] },
        {
          kind: 'grid',
          title: GRAPH_ANALYSIS_STRINGS.monotonicity,
          rows: [
            { expression: `(${formatGraphPeriodicOffset(units.negativeQuarter, units.halfFamily)}, ${formatGraphPeriodicOffset(units.quarter, units.halfFamily)})`, direction: GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing }
          ]
        }
      ]
    };
  }

  if (expression === 'cot(x)') {
    return {
      expressionDisplay: formatExpressionText(expression),
      error: null,
      items: [
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.domain, values: [`x ≠ ${units.halfFamily}`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.range, values: ['y ∈ ℝ'] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.xIntercept, values: [`x = ${formatGraphPeriodicOffset(units.quarter, units.halfFamily)}`] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.yIntercept, values: [GRAPH_ANALYSIS_STRINGS.yInterceptNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.minima, values: [GRAPH_ANALYSIS_STRINGS.minimaNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.maxima, values: [GRAPH_ANALYSIS_STRINGS.maximaNone] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.inflectionPoints, values: [`(${formatGraphPeriodicOffset(units.quarter, units.halfFamily)}, 0)`] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.verticalAsymptotes, values: [`x = ${units.halfFamily}`] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.horizontalAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.horizontalAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.obliqueAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.obliqueAsymptotesNone] },
        { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.parity, values: [GRAPH_ANALYSIS_STRINGS.parityOdd] },
        { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.period, values: [`T = ${units.half}`] },
        {
          kind: 'grid',
          title: GRAPH_ANALYSIS_STRINGS.monotonicity,
          rows: [
            { expression: `(${units.halfFamily}, ${formatGraphPeriodicOffset(units.half, units.halfFamily)})`, direction: GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing }
          ]
        }
      ]
    };
  }

  if (expression === 'sec(x)') {
    return buildExactReciprocalTrigonometricAnalysis(expression, units, {
      domain: `x ≠ ${formatGraphPeriodicOffset(units.quarter, units.halfFamily)}`,
      range: 'y ∈ (-∞, -1] ∪ [1, ∞)',
      yIntercept: 'y = 1',
      minima: `(${units.fullFamily}, 1)`,
      maxima: `(${formatGraphPeriodicOffset(units.half, units.fullFamily)}, -1)`,
      verticalAsymptotes: `x = ${formatGraphPeriodicOffset(units.quarter, units.halfFamily)}`,
      parity: GRAPH_ANALYSIS_STRINGS.parityEven,
      period: units.full
    });
  }

  if (expression === 'csc(x)') {
    return buildExactReciprocalTrigonometricAnalysis(expression, units, {
      domain: `x ≠ ${units.halfFamily}`,
      range: 'y ∈ (-∞, -1] ∪ [1, ∞)',
      yIntercept: GRAPH_ANALYSIS_STRINGS.yInterceptNone,
      minima: `(${formatGraphPeriodicOffset(units.quarter, units.fullFamily)}, 1)`,
      maxima: `(${formatGraphPeriodicOffset(units.threeQuarter, units.fullFamily)}, -1)`,
      verticalAsymptotes: `x = ${units.halfFamily}`,
      parity: GRAPH_ANALYSIS_STRINGS.parityOdd,
      period: units.full
    });
  }

  return null;
}

function buildExactReciprocalTrigonometricAnalysis(expression, units, config) {
  return {
    expressionDisplay: formatExpressionText(expression),
    error: null,
    items: [
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.domain, values: [config.domain] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.range, values: [config.range] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.xIntercept, values: [GRAPH_ANALYSIS_STRINGS.xInterceptNone] },
      { kind: config.yIntercept === GRAPH_ANALYSIS_STRINGS.yInterceptNone ? 'text' : 'math', title: GRAPH_ANALYSIS_STRINGS.yIntercept, values: [config.yIntercept] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.minima, values: [config.minima] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.maxima, values: [config.maxima] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.inflectionPoints, values: [GRAPH_ANALYSIS_STRINGS.featureTooComplexPlural] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.verticalAsymptotes, values: [config.verticalAsymptotes] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.horizontalAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.horizontalAsymptotesNone] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.obliqueAsymptotes, values: [GRAPH_ANALYSIS_STRINGS.obliqueAsymptotesNone] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.parity, values: [config.parity] },
      { kind: 'math', title: GRAPH_ANALYSIS_STRINGS.period, values: [`T = ${config.period}`] },
      { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.monotonicity, values: [GRAPH_ANALYSIS_STRINGS.featureTooComplexPlural] }
    ]
  };
}

function getGraphTrigUnits(angle) {
  if (angle === 'DEG') {
    return {
      mode: angle,
      full: '360',
      fullValue: 360,
      half: '180',
      halfValue: 180,
      quarter: '90',
      quarterValue: 90,
      threeQuarter: '270',
      threeQuarterValue: 270,
      negativeQuarter: '-90',
      negativeQuarterValue: -90,
      fullFamily: '360n',
      halfFamily: '180n'
    };
  }

  if (angle === 'GRAD') {
    return {
      mode: angle,
      full: '400',
      fullValue: 400,
      half: '200',
      halfValue: 200,
      quarter: '100',
      quarterValue: 100,
      threeQuarter: '300',
      threeQuarterValue: 300,
      negativeQuarter: '-100',
      negativeQuarterValue: -100,
      fullFamily: '400n',
      halfFamily: '200n'
    };
  }

  return {
    mode: angle,
    full: '2π',
    fullValue: 2 * Math.PI,
    half: 'π',
    halfValue: Math.PI,
    quarter: 'π/2',
    quarterValue: Math.PI / 2,
    threeQuarter: '3π/2',
    threeQuarterValue: (3 * Math.PI) / 2,
    negativeQuarter: '-π/2',
    negativeQuarterValue: -Math.PI / 2,
    fullFamily: '2nπ',
    halfFamily: 'nπ'
  };
}

function formatGraphAngleValue(value, angle) {
  const normalized = Math.abs(value) <= 1e-10 ? 0 : value;
  if (angle === 'RAD') {
    const piFraction = approximateGraphPiFraction(normalized);
    if (piFraction) {
      return formatGraphPiFraction(piFraction.numerator, piFraction.denominator);
    }
  }

  return formatGraphAnalysisNumber(normalized);
}

function approximateGraphPiFraction(value) {
  if (!Number.isFinite(value)) {
    return null;
  }

  const ratio = value / Math.PI;
  const denominators = [1, 2, 3, 4, 6, 8, 12, 16];
  for (const denominator of denominators) {
    const numerator = Math.round(ratio * denominator);
    if (Math.abs(ratio - numerator / denominator) > 1e-8) {
      continue;
    }

    const divisor = greatestCommonDivisor(Math.abs(numerator), denominator);
    return {
      numerator: numerator / divisor,
      denominator: denominator / divisor
    };
  }

  return null;
}

function formatGraphPiFraction(numerator, denominator) {
  if (numerator === 0) {
    return '0';
  }

  const sign = numerator < 0 ? '-' : '';
  const absoluteNumerator = Math.abs(numerator);
  if (denominator === 1) {
    return `${sign}${absoluteNumerator === 1 ? 'π' : `${absoluteNumerator}π`}`;
  }

  return `${sign}${absoluteNumerator === 1 ? 'π' : `${absoluteNumerator}π`}/${denominator}`;
}

function greatestCommonDivisor(left, right) {
  let a = Math.trunc(left);
  let b = Math.trunc(right);

  while (b !== 0) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }

  return Math.abs(a) || 1;
}

function formatGraphPeriodicOffset(offset, family) {
  return offset ? `${offset} + ${family}` : family;
}

// Universal features of t^p sin(t) and t^p cos(t) in radians. Each
// bracket below contains one sign change of the indicated derivative.
// Portal 2 packs these dimensionless constants to avoid single-precision
// root finding. Scaling and interval selection happen in the game.
export function sineProfile(quotient, cosine = false, squared = false) {
  const halfWaves = 32;
  const power = quotient ? -1 : squared ? 2 : 1;
  const wave = cosine ? Math.cos : Math.sin;
  const slope = cosine ? t => -Math.sin(t) : Math.cos;
  const derivative = t => power * wave(t) + t * slope(t);
  const curvature = t => (power * (power - 1) - t * t) * wave(t) + 2 * power * t * slope(t);
  function solve(fn, start) {
    let lo = start * Math.PI;
    let hi = lo + Math.PI / 2;
    const negative = fn(lo) < 0;
    for (let i = 0; i < 54; i += 1) {
      const mid = (lo + hi) / 2;
      if ((fn(mid) < 0) === negative) lo = mid;
      else hi = mid;
    }
    const x = (lo + hi) / 2;
    return [x, quotient ? wave(x) / x : x ** power * wave(x)];
  }
  const turns = [];
  const bends = [];
  for (let n = 0; n < halfWaves; n += 1) {
    // cos(t)/t has no turn before π/2 and no bend before π.
    if (!quotient || cosine || n) turns.push(solve(derivative, quotient !== cosine ? n : n + 0.5));
    if (!quotient || !cosine || n) bends.push(solve(curvature, quotient !== cosine ? n + 0.5 : n));
  }
  return { limit: halfWaves * Math.PI, turns, bends };
}

// A sin(t) + B cos(2t) is a quadratic in s = sin(t). Solve on a
// single full turn, so the extrema repeat outside the visible window.
function buildHarmonicSum(expression, first, second, angle) {
  const [wave, double] = first.func === 'sin' ? [first, second] : [second, first];
  if (wave.func !== 'sin' || double.func !== 'cos' || double.linear.slope !== 2 * wave.linear.slope ||
      [first, second].some(term => term.transform || term.offset || term.linear.intercept || !term.amplitude)) return null;
  const a = wave.amplitude * Math.sign(wave.linear.slope);
  const b = double.amplitude;
  const speed = Math.abs(wave.linear.slope);
  const units = getGraphTrigUnits(angle);
  const q = units.quarterValue;
  const family = { linear: { slope: speed, intercept: 0 } };
  const solve = x => x ? formatExactTrigSolvedFamily(x, units.fullFamily, family, angle) :
    formatExactTrigSolvedFamily(units.fullFamily, family, angle);
  const value = s => a * s + b * (1 - 2 * s * s);
  const point = (t, s) => `(${solve(t)}, ${formatGraphAnalysisNumber(value(s))})`;
  const phases = s => {
    const phase = radiansToAngle(Math.asin(s), angle);
    return Math.abs(s) === 1 ? [phase] : [phase, 2 * q - phase];
  };
  const roots = graphQuadraticRoots([b, a, -2 * b]).filter(s => Math.abs(s) <= 1)
    .flatMap(s => phases(s).map(solve));
  const bends = graphQuadraticRoots([-4 * b, -a, 8 * b]).filter(s => Math.abs(s) < 1)
    .flatMap(s => phases(s).map(t => point(t, s)));
  const vertex = a / (4 * b);
  const turns = [{ t: -q, s: -1 }, { t: q, s: 1 }];
  if (Math.abs(vertex) < 1) turns.push(...phases(vertex).map(t => ({ t, s: vertex })));
  turns.sort((left, right) => left.t - right.t);
  const levels = turns.map(({ s }) => value(s));
  const minima = [];
  const maxima = [];
  const rows = turns.map(({ t, s }, i) => {
    const next = (i + 1) % turns.length;
    const rising = levels[next] > levels[i];
    (rising ? minima : maxima).push(point(t, s));
    return graphDirection(rising, `(${solve(t)}, ${solve(next ? turns[next].t : 3 * q)})`);
  });
  return exactGraphResult(expression, {
    range: formatExactTrigBoundedRange(Math.min(...levels), Math.max(...levels)), roots, y0: b,
    minima, maxima, bends, period: 'T = ' + formatExactTrigPeriod(units.fullValue, family, angle), rows
  });
}

// Equal weights give a whole interval of minima between two cusps.
// A linear term can also dominate a sine wave at every point.
function buildSumAnalysis(expression, ast, angle) {
  if (!ast || !['+', '-'].includes(ast.operator) || ast.type !== 'binary') return null;
  const sign = ast.operator === '+' ? 1 : -1;
  const a = extractGraphFamily(ast.left, angle);
  const b = extractGraphFamily(ast.right, angle);
  const f = formatGraphAnalysisNumber;
  const strings = GRAPH_ANALYSIS_STRINGS;
  if (a?.func === 'abs' && b?.func === 'abs' && !a.offset && !b.offset) {
    const weight = a.amplitude * Math.abs(a.linear.slope);
    if (!weight || weight !== sign * b.amplitude * Math.abs(b.linear.slope)) return null;
    const [left, right] = [a, b].map(term => -term.linear.intercept / term.linear.slope).sort((x, y) => x - y);
    if (left === right) return null;
    const level = weight * (right - left);
    const positive = weight > 0;
    return exactGraphResult(expression, {
      y0: weight * (Math.abs(left) + Math.abs(right)),
      range: positive ? `y ∈ [${f(level)}, ∞)` : `y ∈ (-∞, ${f(level)}]`,
      [positive ? 'minima' : 'maxima']: [`x ∈ [${f(left)}, ${f(right)}], y = ${f(level)}`],
      parity: left === -right ? strings.parityEven : strings.parityNeither,
      rows: [graphDirection(!positive, `(-∞, ${f(left)})`),
        { expression: `(${f(left)}, ${f(right)})`, direction: strings.monotonicityConstant },
        graphDirection(positive, `(${f(right)}, ∞)`)]
    });
  }
  if (a && b) return buildHarmonicSum(expression, a, { ...b, amplitude: sign * b.amplitude }, angle);
  const wave = a ?? b;
  if (wave?.func !== 'sin' || wave.transform || wave.linear.intercept || wave.offset || !wave.amplitude) return null;
  const line = extractScientificLinearTerm(a ? ast.right : ast.left, angle);
  if (!line?.slope || line.intercept) return null;
  const m = line.slope * (a ? sign : 1);
  const speed = Math.abs(wave.linear.slope);
  if (Math.abs(m) < Math.abs(wave.amplitude * angleToRadians(speed, angle))) return null;
  const family = getGraphTrigUnits(angle).halfFamily;
  const x = speed === 1 ? family : `(${family})/${f(speed)}`;
  const y = m === 1 ? x : `${f(m)}(${x})`;
  return exactGraphResult(expression, {
    range: 'y ∈ ℝ', y0: 0, roots: ['x = 0'], parity: strings.parityOdd,
    bends: [`(${x}, ${y})`], rows: [graphDirection(m > 0)]
  });
}

function buildSineEnvelopeAnalysis(expression, ast, angle) {
  if (!ast || !['*', '/'].includes(ast.operator)) return null;
  const quotient = ast.operator === '/';
  let wave = extractGraphFamily(ast.left, angle);
  let factor = ast.right;
  if (!quotient && !['sin', 'cos'].includes(wave?.func)) {
    wave = extractGraphFamily(ast.right, angle);
    factor = ast.left;
  }
  if (!['sin', 'cos'].includes(wave?.func) || wave.offset || wave.transform || wave.linear.intercept) return null;
  const cosine = wave.func === 'cos';
  const poly = graphQuadratic(factor, angle);
  if (!poly || poly[0] || (!poly[1] && !poly[2])) return null;
  const squared = !!poly[2];
  if (squared && (quotient || cosine || poly[1])) return null;
  const frequency = angleToRadians(wave.linear.slope, angle);
  const speed = Math.abs(frequency);
  const magnitude = quotient ? speed / poly[1] : squared ? poly[2] / speed ** 2 : poly[1] / speed;
  const scale = wave.amplitude * magnitude * (cosine ? 1 : Math.sign(frequency));
  if (!Number.isFinite(scale) || !scale) return null;
  const profile = sineProfile(quotient, cosine, squared);
  const odd = cosine || squared;
  const extent = Math.min(48, profile.limit / speed);
  const scalePoints = points => points.filter(([x]) => x < extent * speed)
    .map(([x, y]) => ({ x: x / speed, y: y * scale }));
  const turns = scalePoints(profile.turns);
  const bends = scalePoints(profile.bends);
  const reflect = points => points.map(({ x, y }) => ({ x: -x, y: odd ? -y : y })).reverse();
  const minima = [];
  const maxima = [];
  const rows = [];
  let increasing = quotient ? scale < 0 : scale > 0;
  let start = '0';
  for (const point of [...turns, { x: extent }]) {
    const end = formatGraphAnalysisNumber(point.x);
    rows.push(graphDirection(increasing, `(${start}, ${end})`));
    rows.unshift(graphDirection(odd ? increasing : !increasing, `(-${end}, ${start === '0' ? '0' : '-' + start})`));
    if (point.y != null) (increasing ? maxima : minima).push(point);
    increasing = !increasing;
    start = end;
  }
  const points = (list, mirror, origin = false) => [
    ...reflect(odd ? mirror : list), ...(origin ? [{ x: 0, y: 0 }] : []), ...list
  ].map(({ x, y }) => formatGraphPoint(x, y));

  const slope = Math.abs(wave.linear.slope);
  const units = getGraphTrigUnits(angle);
  const family = cosine ? units.quarter + ' + ' + units.halfFamily : units.halfFamily;
  const zeros = slope === 1 ? family : `(${family})/${formatGraphAnalysisNumber(slope)}`;
  const roots = cosine ? (quotient ? [zeros] : ['x = 0', zeros]) : [quotient ? zeros + ', n ≠ 0' : zeros];
  // The other lobes decay. At every nonzero stationary point of
  // sin(t)/t, the absolute value is 1/sqrt(1+t²).
  const firstMinimum = formatGraphAnalysisNumber(profile.turns[0][1] * scale);
  const peak = formatGraphAnalysisNumber(scale);
  const range = scale > 0 ? `[${firstMinimum}, ${peak})` : `(${peak}, ${firstMinimum}]`;
  return exactGraphResult(expression, {
    domain: quotient ? 'x ∈ (-∞, 0) ∪ (0, ∞)' : 'x ∈ ℝ',
    range: quotient && !cosine ? 'y ∈ ' + range : 'y ∈ ℝ',
    roots, y0: quotient ? null : 0, poles: quotient && cosine ? ['x = 0'] : [],
    minima: points(minima, maxima, !quotient && !odd && scale > 0),
    maxima: points(maxima, minima, !quotient && !odd && scale < 0),
    bends: points(bends, bends, !quotient && odd), limits: quotient ? ['y = 0'] : [],
    parity: odd ? GRAPH_ANALYSIS_STRINGS.parityOdd : GRAPH_ANALYSIS_STRINGS.parityEven,
    period: GRAPH_ANALYSIS_STRINGS.periodicityNotPeriodic, rows
  });
}

function buildNumericGraphAnalysis(expression, angle) {
  const samples = sampleGraphFunction(expression, angle, -48, 48, 0.2);
  const finiteSamples = samples.filter((sample) => Number.isFinite(sample.y));

  if (finiteSamples.length < 8) {
    return {
      expressionDisplay: formatExpressionText(expression),
      error: GRAPH_ANALYSIS_STRINGS.analysisNotSupported,
      items: []
    };
  }

  const symbolicRoots = detectGraphSymbolicRoots(expression, angle);
  const roots = symbolicRoots.length ? symbolicRoots : detectGraphRoots(expression, angle, samples);
  const symbolicExtrema = detectGraphSymbolicExtrema(expression, angle);
  const minima = symbolicExtrema.minima.length ? symbolicExtrema.minima : detectGraphExtrema(samples, 'min');
  const maxima = symbolicExtrema.maxima.length ? symbolicExtrema.maxima : detectGraphExtrema(samples, 'max');
  const symbolicInflectionPoints = detectGraphSymbolicInflectionPoints(expression, angle);
  const inflectionPoints = symbolicInflectionPoints.length ? symbolicInflectionPoints : detectGraphInflectionPoints(samples);
  const verticalAsymptotes = detectGraphVerticalAsymptotes(expression, angle, samples);
  const domainIntervals = detectGraphDomainIntervals(samples);
  addGraphBoundaryAsymptotes(expression, angle, samples, domainIntervals, verticalAsymptotes);
  addGraphEndpointExtrema(samples, domainIntervals, verticalAsymptotes, minima, maxima);
  const horizontalAsymptotes = detectGraphHorizontalAsymptotes(expression, angle);
  const obliqueAsymptotes = detectGraphObliqueAsymptotes(expression, angle, horizontalAsymptotes.length > 0);
  const parity = detectGraphParity(expression, angle);
  const periodicity = detectGraphPeriodicity(expression, angle);
  const monotonicityRows = detectGraphMonotonicity(samples, minima, maxima, domainIntervals, verticalAsymptotes);
  const yIntercept = evaluateGraphAnalysisValue(expression, 0, angle);

  const rangeValues = [
    ...finiteSamples.map((sample) => sample.y),
    ...minima.map((point) => point.y),
    ...maxima.map((point) => point.y),
    ...inflectionPoints.map((point) => point.y).filter(Number.isFinite),
    Number.isFinite(yIntercept) ? yIntercept : null
  ].filter(Number.isFinite);
  const minRange = Math.min(...rangeValues);
  const maxRange = Math.max(...rangeValues);
  const { unboundedLow, unboundedHigh } = estimateGraphRangeBounds(expression, angle, finiteSamples, minRange, maxRange, verticalAsymptotes);

  const rangeLabel = shouldSplitGraphRangeAroundZero(verticalAsymptotes, horizontalAsymptotes, roots, finiteSamples)
    ? formatGraphSplitZeroRange(finiteSamples, minima, maxima, yIntercept)
    : formatGraphRange(minRange, maxRange, unboundedLow, unboundedHigh);
  const domainLabel = domainIntervals.length ? formatGraphDomain(domainIntervals, samples, verticalAsymptotes) : GRAPH_ANALYSIS_STRINGS.domainNone;

  const items = [
    { kind: domainLabel === GRAPH_ANALYSIS_STRINGS.domainNone ? 'text' : 'math', title: GRAPH_ANALYSIS_STRINGS.domain, values: [domainLabel] },
    { kind: rangeLabel === GRAPH_ANALYSIS_STRINGS.rangeNone ? 'text' : 'math', title: GRAPH_ANALYSIS_STRINGS.range, values: [rangeLabel] },
    { kind: roots.length ? 'math' : 'text', title: GRAPH_ANALYSIS_STRINGS.xIntercept, values: roots.length ? roots.map((root) => formatGraphEquality('x', root)) : [GRAPH_ANALYSIS_STRINGS.xInterceptNone] },
    { kind: Number.isFinite(yIntercept) ? 'math' : 'text', title: GRAPH_ANALYSIS_STRINGS.yIntercept, values: Number.isFinite(yIntercept) ? [formatGraphEquality('y', yIntercept)] : [GRAPH_ANALYSIS_STRINGS.yInterceptNone] },
    { kind: minima.length ? 'math' : 'text', title: GRAPH_ANALYSIS_STRINGS.minima, values: minima.length ? minima.map((point) => formatGraphPoint(point.x, point.y)) : [GRAPH_ANALYSIS_STRINGS.minimaNone] },
    { kind: maxima.length ? 'math' : 'text', title: GRAPH_ANALYSIS_STRINGS.maxima, values: maxima.length ? maxima.map((point) => formatGraphPoint(point.x, point.y)) : [GRAPH_ANALYSIS_STRINGS.maximaNone] },
    { kind: inflectionPoints.length ? 'math' : 'text', title: GRAPH_ANALYSIS_STRINGS.inflectionPoints, values: inflectionPoints.length ? inflectionPoints.map((point) => formatGraphPoint(point.x, point.y)) : [GRAPH_ANALYSIS_STRINGS.inflectionNone] },
    { kind: verticalAsymptotes.length ? 'math' : 'text', title: GRAPH_ANALYSIS_STRINGS.verticalAsymptotes, values: verticalAsymptotes.length ? verticalAsymptotes.map((value) => formatGraphEquality('x', value)) : [GRAPH_ANALYSIS_STRINGS.verticalAsymptotesNone] },
    { kind: horizontalAsymptotes.length ? 'math' : 'text', title: GRAPH_ANALYSIS_STRINGS.horizontalAsymptotes, values: horizontalAsymptotes.length ? horizontalAsymptotes : [GRAPH_ANALYSIS_STRINGS.horizontalAsymptotesNone] },
    { kind: obliqueAsymptotes.length ? 'math' : 'text', title: GRAPH_ANALYSIS_STRINGS.obliqueAsymptotes, values: obliqueAsymptotes.length ? obliqueAsymptotes : [GRAPH_ANALYSIS_STRINGS.obliqueAsymptotesNone] },
    { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.parity, values: [parity] }
  ];

  if (periodicity) {
    items.push({ kind: periodicity === GRAPH_ANALYSIS_STRINGS.periodicityNotPeriodic ? 'text' : 'math', title: GRAPH_ANALYSIS_STRINGS.period, values: [periodicity] });
  }

  items.push(
    monotonicityRows.length
      ? { kind: 'grid', title: GRAPH_ANALYSIS_STRINGS.monotonicity, rows: monotonicityRows }
      : { kind: 'text', title: GRAPH_ANALYSIS_STRINGS.monotonicity, values: [GRAPH_ANALYSIS_STRINGS.monotonicityError] }
  );

  return {
    expressionDisplay: formatExpressionText(expression),
    error: null,
    items
  };
}

function detectGraphSymbolicRoots(expression, angle) {
  return solveGraphExpressionWithCas(expression)
    .filter((value) => {
      const y = evaluateGraphAnalysisValue(expression, value, angle);
      return Number.isFinite(y) && Math.abs(y) <= 1e-6;
    })
    .sort((left, right) => left - right);
}

function detectGraphSymbolicExtrema(expression, angle) {
  const criticalPoints = solveGraphDerivativeWithCas(expression, 1);
  const minima = [];
  const maxima = [];

  for (const x of criticalPoints) {
    const point = createGraphAnalysisPoint(expression, angle, x);
    if (!point) {
      continue;
    }

    const classification = classifyGraphCriticalPoint(expression, angle, x);
    if (classification === 'min') {
      pushUniqueApproximatePoint(minima, point, 1e-5);
    }
    if (classification === 'max') {
      pushUniqueApproximatePoint(maxima, point, 1e-5);
    }
  }

  minima.sort((left, right) => left.x - right.x);
  maxima.sort((left, right) => left.x - right.x);

  return { minima, maxima };
}

function detectGraphSymbolicInflectionPoints(expression, angle) {
  const candidates = solveGraphDerivativeWithCas(expression, 2);
  const points = [];

  for (const x of candidates) {
    if (!isGraphInflectionPoint(expression, angle, x)) {
      continue;
    }

    const point = createGraphAnalysisPoint(expression, angle, x);
    if (point) {
      pushUniqueApproximatePoint(points, point, 1e-5);
    }
  }

  points.sort((left, right) => left.x - right.x);

  return points;
}

function createGraphAnalysisPoint(expression, angle, x) {
  const y = evaluateGraphAnalysisValue(expression, x, angle);
  if (!Number.isFinite(y)) {
    return null;
  }

  return { x, y };
}

function classifyGraphCriticalPoint(expression, angle, x) {
  const delta = Math.max(1e-4, Math.min(1e-2, (Math.abs(x) * 1e-4) + 1e-4));
  const left = evaluateGraphAnalysisValue(expression, x - delta, angle);
  const middle = evaluateGraphAnalysisValue(expression, x, angle);
  const right = evaluateGraphAnalysisValue(expression, x + delta, angle);

  if (![left, middle, right].every(Number.isFinite)) {
    return null;
  }

  const leftSlope = middle - left;
  const rightSlope = right - middle;

  // Compare changes to the local magnitude. A fixed absolute threshold
  // discards genuine flat minima such as x^6 at the origin.
  const tolerance = 32 * Number.EPSILON * Math.max(Math.abs(left), Math.abs(middle), Math.abs(right));
  if (leftSlope < -tolerance && rightSlope > tolerance) {
    return 'min';
  }

  if (leftSlope > tolerance && rightSlope < -tolerance) {
    return 'max';
  }

  return null;
}

function isGraphInflectionPoint(expression, angle, x) {
  // Near a high-order zero, the linear term can round away both
  // second differences. Widen the stencil until both signs are clear.
  const initial = Math.min(2e-2, (Math.abs(x) * 2e-4) + 5e-4);
  for (let delta = initial; delta <= 0.05; delta *= 4) {
    const left = approximateGraphSecondDerivative(expression, angle, x - delta, delta / 2);
    const right = approximateGraphSecondDerivative(expression, angle, x + delta, delta / 2);
    if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
    if (left && right) return Math.sign(left) !== Math.sign(right);
  }
  return false;
}

function approximateGraphSecondDerivative(expression, angle, x, delta) {
  const previous = evaluateGraphAnalysisValue(expression, x - delta, angle);
  const current = evaluateGraphAnalysisValue(expression, x, angle);
  const next = evaluateGraphAnalysisValue(expression, x + delta, angle);

  if (![previous, current, next].every(Number.isFinite)) {
    return null;
  }

  const difference = (previous - current) + (next - current);
  const noise = 32 * Number.EPSILON * Math.max(Math.abs(previous), Math.abs(current), Math.abs(next));
  return Math.abs(difference) > noise ? difference : 0;
}

function sampleGraphFunction(expression, angle, start, end, step) {
  const samples = [];
  const sampleCount = Math.round((end - start) / step);
  for (let index = 0; index <= sampleCount; index += 1) {
    const x = Number((start + (index * step)).toFixed(12));
    samples.push({ x, y: evaluateGraphAnalysisValue(expression, x, angle) });
  }
  return samples;
}

function evaluateGraphAnalysisValue(expression, x, angle) {
  try {
    const value = evaluateScientificExpression(expression, { x, angle });
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function detectGraphDomainIntervals(samples) {
  const intervals = [];
  let startIndex = null;

  for (let index = 0; index < samples.length; index += 1) {
    const isValid = Number.isFinite(samples[index].y);
    if (isValid && startIndex == null) {
      startIndex = index;
    }

    const nextIsValid = index + 1 < samples.length ? Number.isFinite(samples[index + 1].y) : false;
    if (startIndex != null && (!isValid || !nextIsValid || index === samples.length - 1)) {
      const endIndex = isValid ? index : index - 1;
      if (endIndex >= startIndex) {
        intervals.push({ startIndex, endIndex });
      }
      startIndex = null;
    }
  }

  return intervals;
}

function formatGraphDomain(intervals, samples, asymptotes = []) {
  if (!intervals.length) {
    return GRAPH_ANALYSIS_STRINGS.domainNone;
  }

  if (intervals.length === 1 && intervals[0].startIndex === 0 && intervals[0].endIndex === samples.length - 1) {
    return 'x ∈ ℝ';
  }

  const lastIndex = samples.length - 1;
  const ranges = intervals.map((interval) => {
    const boundary = resolveGraphDomainIntervalBoundary(interval, samples, asymptotes);
    const start = interval.startIndex === 0 ? '-∞' : boundary.start.value;
    const end = interval.endIndex === lastIndex ? '∞' : boundary.end.value;
    const startBrace = interval.startIndex === 0 ? '(' : boundary.start.brace;
    const endBrace = interval.endIndex === lastIndex ? ')' : boundary.end.brace;
    return `${startBrace}${start}, ${end}${endBrace}`;
  });

  return `x ∈ ${ranges.join(' ∪ ')}`;
}

function resolveGraphDomainIntervalBoundary(interval, samples, asymptotes) {
  const step = samples.length > 1 ? Math.abs(samples[1].x - samples[0].x) : 0.2;
  const startSample = samples[interval.startIndex];
  const endSample = samples[interval.endIndex];
  const previousSample = samples[interval.startIndex - 1] ?? null;
  const nextSample = samples[interval.endIndex + 1] ?? null;
  const startAsymptote = previousSample && !Number.isFinite(previousSample.y)
    ? findNearestAsymptote((previousSample.x + startSample.x) / 2, asymptotes, step)
    : null;
  const endAsymptote = nextSample && !Number.isFinite(nextSample.y)
    ? findNearestAsymptote((endSample.x + nextSample.x) / 2, asymptotes, step)
    : null;

  return {
    start: startAsymptote != null
      ? { value: formatGraphAnalysisNumber(startAsymptote), number: startAsymptote, brace: '(', inclusive: false }
      : {
        value: formatGraphAnalysisNumber(startSample.x),
        number: startSample.x,
        brace: previousSample && !Number.isFinite(previousSample.y) ? '[' : '(',
        inclusive: true
      },
    end: endAsymptote != null
      ? { value: formatGraphAnalysisNumber(endAsymptote), number: endAsymptote, brace: ')', inclusive: false }
      : {
        value: formatGraphAnalysisNumber(endSample.x),
        number: endSample.x,
        brace: nextSample && !Number.isFinite(nextSample.y) ? ']' : ')',
        inclusive: true
      }
  };
}

function findNearestAsymptote(target, asymptotes, tolerance) {
  return asymptotes.find((value) => Math.abs(value - target) <= tolerance + 1e-8) ?? null;
}

function formatGraphRange(minValue, maxValue, unboundedLow, unboundedHigh) {
  if (!Number.isFinite(minValue) || !Number.isFinite(maxValue)) {
    return GRAPH_ANALYSIS_STRINGS.rangeNone;
  }

  if (unboundedLow && unboundedHigh) {
    return 'y ∈ ℝ';
  }

  const lower = unboundedLow ? '-∞' : formatGraphAnalysisNumber(minValue);
  const upper = unboundedHigh ? '∞' : formatGraphAnalysisNumber(maxValue);
  const startBrace = unboundedLow ? '(' : '[';
  const endBrace = unboundedHigh ? ')' : ']';
  return `y ∈ ${startBrace}${lower}, ${upper}${endBrace}`;
}

function estimateGraphRangeBounds(expression, angle, finiteSamples, minValue, maxValue, verticalAsymptotes) {
  const edgeSamples = [...finiteSamples.slice(0, 4), ...finiteSamples.slice(-4)];
  const upperTouchesEdge = edgeSamples.some((sample) => Math.abs(sample.y - maxValue) <= 1e-6);
  const lowerTouchesEdge = edgeSamples.some((sample) => Math.abs(sample.y - minValue) <= 1e-6);
  const asymptoteProbes = verticalAsymptotes.flatMap((asymptote) => {
    const offsets = [1e-1, 1e-2, 1e-4, 1e-6];
    return offsets.flatMap((offset) => [
      evaluateGraphAnalysisValue(expression, asymptote - offset, angle),
      evaluateGraphAnalysisValue(expression, asymptote + offset, angle)
    ]);
  }).filter(Number.isFinite);

  const asymptoteLow = asymptoteProbes.length ? Math.min(...asymptoteProbes) : null;
  const asymptoteHigh = asymptoteProbes.length ? Math.max(...asymptoteProbes) : null;
  const positiveInfinityProbes = [64, 128, 256, 512].map((x) => evaluateGraphAnalysisValue(expression, x, angle)).filter(Number.isFinite);
  const negativeInfinityProbes = [-64, -128, -256, -512].map((x) => evaluateGraphAnalysisValue(expression, x, angle)).filter(Number.isFinite);
  const positiveTrend = classifyGraphProbeTrend(positiveInfinityProbes);
  const negativeTrend = classifyGraphProbeTrend(negativeInfinityProbes);

  return {
    unboundedLow:
      (minValue < -10 && lowerTouchesEdge)
      || (Number.isFinite(asymptoteLow) && asymptoteLow < -4)
      || (positiveTrend === 'decreasing' && positiveInfinityProbes.at(-1) < minValue - 0.5 && Math.abs(positiveInfinityProbes.at(-1) - positiveInfinityProbes[0]) > 0.5)
      || (negativeTrend === 'decreasing' && negativeInfinityProbes.at(-1) < minValue - 0.5 && Math.abs(negativeInfinityProbes.at(-1) - negativeInfinityProbes[0]) > 0.5),
    unboundedHigh:
      (maxValue > 10 && upperTouchesEdge)
      || (Number.isFinite(asymptoteHigh) && asymptoteHigh > 4)
      || (positiveTrend === 'increasing' && positiveInfinityProbes.at(-1) > maxValue + 0.5 && Math.abs(positiveInfinityProbes.at(-1) - positiveInfinityProbes[0]) > 0.5)
      || (negativeTrend === 'increasing' && negativeInfinityProbes.at(-1) > maxValue + 0.5 && Math.abs(negativeInfinityProbes.at(-1) - negativeInfinityProbes[0]) > 0.5)
  };
}

function shouldSplitGraphRangeAroundZero(verticalAsymptotes, horizontalAsymptotes, roots, finiteSamples) {
  if (!verticalAsymptotes.length || roots.length) {
    return false;
  }

  const horizontalZero = horizontalAsymptotes.some((value) => /^y\s*[=≈]\s*0(?:\b|$)/.test(value));
  if (!horizontalZero) {
    return false;
  }

  return finiteSamples.some((sample) => sample.y > 1e-6) || finiteSamples.some((sample) => sample.y < -1e-6);
}

function formatGraphSplitZeroRange(finiteSamples, minima, maxima, yIntercept) {
  const hasPositive = finiteSamples.some((sample) => sample.y > 1e-6);
  const hasNegative = finiteSamples.some((sample) => sample.y < -1e-6);
  const parts = [];

  if (hasNegative) {
    const attainedNegativeUpper = [
      ...maxima.filter((point) => point.y < -1e-6).map((point) => point.y),
      ...(Number.isFinite(yIntercept) && yIntercept < -1e-6 ? [yIntercept] : [])
    ];

    if (attainedNegativeUpper.length) {
      parts.push(`(-∞, ${formatGraphAnalysisNumber(Math.max(...attainedNegativeUpper))}]`);
    } else {
      parts.push('(-∞, 0)');
    }
  }

  if (hasPositive) {
    const attainedPositiveLower = [
      ...minima.filter((point) => point.y > 1e-6).map((point) => point.y),
      ...(Number.isFinite(yIntercept) && yIntercept > 1e-6 ? [yIntercept] : [])
    ];

    if (attainedPositiveLower.length) {
      parts.push(`[${formatGraphAnalysisNumber(Math.min(...attainedPositiveLower))}, ∞)`);
    } else {
      parts.push('(0, ∞)');
    }
  }

  if (parts.length) {
    return `y ∈ ${parts.join(' ∪ ')}`;
  }

  return GRAPH_ANALYSIS_STRINGS.rangeNone;
}

function detectGraphRoots(expression, angle, samples) {
  const roots = [];

  for (let index = 0; index < samples.length; index += 1) {
    const current = samples[index];
    if (!Number.isFinite(current.y)) {
      continue;
    }

    if (Math.abs(current.y) <= 1e-4) {
      pushUniqueApproximateValue(roots, current.x, 0.2);
    }

    const next = samples[index + 1];
    if (!next || !Number.isFinite(next.y)) {
      continue;
    }

    if (current.y === 0 || next.y === 0 || Math.sign(current.y) === Math.sign(next.y)) {
      continue;
    }

    if (Math.min(Math.abs(current.y), Math.abs(next.y)) > 1 && Math.abs(current.y - next.y) > 4) {
      continue;
    }

    const root = refineGraphRoot(expression, angle, current.x, next.x);
    if (Number.isFinite(root)) {
      pushUniqueApproximateValue(roots, root, 0.2);
    }
  }

  return roots.sort((left, right) => left - right);
}

function refineGraphRoot(expression, angle, left, right) {
  let low = left;
  let high = right;
  let lowValue = evaluateGraphAnalysisValue(expression, low, angle);
  let highValue = evaluateGraphAnalysisValue(expression, high, angle);

  if (!Number.isFinite(lowValue) || !Number.isFinite(highValue)) {
    return null;
  }

  for (let iteration = 0; iteration < 28; iteration += 1) {
    const mid = (low + high) / 2;
    const midValue = evaluateGraphAnalysisValue(expression, mid, angle);
    if (!Number.isFinite(midValue)) {
      return mid;
    }
    if (Math.abs(midValue) < 1e-7) {
      return mid;
    }
    if (Math.sign(lowValue) === Math.sign(midValue)) {
      low = mid;
      lowValue = midValue;
    } else {
      high = mid;
      highValue = midValue;
    }
  }

  return (low + high) / 2;
}

function detectGraphExtrema(samples, kind) {
  const points = [];

  for (let index = 1; index < samples.length - 1; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    const next = samples[index + 1];

    if (![previous.y, current.y, next.y].every(Number.isFinite)) {
      continue;
    }

    const leftSlope = current.y - previous.y;
    const rightSlope = next.y - current.y;

    if (kind === 'min' && leftSlope < -1e-3 && rightSlope > 1e-3) {
      pushUniqueApproximatePoint(points, current, 0.35);
    }

    if (kind === 'max' && leftSlope > 1e-3 && rightSlope < -1e-3) {
      pushUniqueApproximatePoint(points, current, 0.35);
    }
  }

  return points;
}

function addGraphEndpointExtrema(samples, domainIntervals, verticalAsymptotes, minima, maxima) {
  for (const interval of domainIntervals) {
    const boundary = resolveGraphDomainIntervalBoundary(interval, samples, verticalAsymptotes);
    if (interval.startIndex > 0) {
      addGraphEndpointExtremum(samples, interval.startIndex, interval.startIndex + 1, boundary.start, minima, maxima);
    }
    if (interval.endIndex < samples.length - 1) {
      addGraphEndpointExtremum(samples, interval.endIndex, interval.endIndex - 1, boundary.end, minima, maxima);
    }
  }
}

function addGraphEndpointExtremum(samples, boundaryIndex, neighborIndex, boundary, minima, maxima) {
  if (!boundary?.inclusive) {
    return;
  }

  const boundarySample = samples[boundaryIndex];
  const neighborSample = samples[neighborIndex];
  if (!boundarySample || !neighborSample || ![boundarySample.y, neighborSample.y].every(Number.isFinite)) {
    return;
  }

  if (Math.abs(boundary.number - boundarySample.x) > 1e-8) {
    return;
  }

  const delta = neighborSample.y - boundarySample.y;
  if (delta > 1e-3) {
    pushUniqueApproximatePoint(minima, boundarySample, 0.2);
  } else if (delta < -1e-3) {
    pushUniqueApproximatePoint(maxima, boundarySample, 0.2);
  }
}

function detectGraphInflectionPoints(samples) {
  const points = [];
  let lastSecondDerivative = null;

  for (let index = 1; index < samples.length - 1; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    const next = samples[index + 1];

    if (![previous.y, current.y, next.y].every(Number.isFinite)) {
      lastSecondDerivative = null;
      continue;
    }

    const secondDerivative = next.y - (2 * current.y) + previous.y;
    if (Math.abs(secondDerivative) < 1e-3) {
      continue;
    }

    if (lastSecondDerivative != null && Math.sign(lastSecondDerivative) !== Math.sign(secondDerivative)) {
      pushUniqueApproximatePoint(points, current, 0.4);
    }

    lastSecondDerivative = secondDerivative;
  }

  return points;
}

function detectGraphVerticalAsymptotes(expression, angle, samples) {
  const asymptotes = [];
  const step = samples.length > 1 ? Math.abs(samples[1].x - samples[0].x) : 0.2;

  for (let index = 0; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    const next = samples[index + 1];

    if (!current || Number.isFinite(current.y)) {
      continue;
    }

    const hasFiniteLeft = Number.isFinite(previous?.y);
    const hasFiniteRight = Number.isFinite(next?.y);
    if (!hasFiniteLeft && !hasFiniteRight) {
      continue;
    }

    if (sideShowsAsymptoticGrowth(expression, angle, current.x, step, -1, hasFiniteLeft)
      || sideShowsAsymptoticGrowth(expression, angle, current.x, step, 1, hasFiniteRight)) {
      pushUniqueApproximateValue(asymptotes, current.x, step * 1.5);
    }
  }

  for (let index = 0; index < samples.length - 1; index += 1) {
    const current = samples[index];
    const next = samples[index + 1];
    if (![current.y, next.y].every(Number.isFinite)) {
      continue;
    }

    if (Math.sign(current.y) === Math.sign(next.y)) {
      continue;
    }

    if (Math.min(Math.abs(current.y), Math.abs(next.y)) < 4 || Math.abs(current.y - next.y) < 8) {
      continue;
    }

    const candidate = (current.x + next.x) / 2;
    if (sideShowsAsymptoticGrowth(expression, angle, candidate, step, -1, true)
      || sideShowsAsymptoticGrowth(expression, angle, candidate, step, 1, true)) {
      pushUniqueApproximateValue(asymptotes, candidate, step * 1.5);
    }
  }

  return asymptotes.sort((left, right) => left - right);
}

function addGraphBoundaryAsymptotes(expression, angle, samples, domainIntervals, asymptotes) {
  const step = samples.length > 1 ? Math.abs(samples[1].x - samples[0].x) : 0.2;

  for (const interval of domainIntervals) {
    const previous = samples[interval.startIndex - 1];
    if (previous && !Number.isFinite(previous.y) && sideShowsAsymptoticGrowth(expression, angle, previous.x, step, 1, true)) {
      pushUniqueApproximateValue(asymptotes, previous.x, step * 1.5);
    }

    const next = samples[interval.endIndex + 1];
    if (next && !Number.isFinite(next.y) && sideShowsAsymptoticGrowth(expression, angle, next.x, step, -1, true)) {
      pushUniqueApproximateValue(asymptotes, next.x, step * 1.5);
    }
  }

  asymptotes.sort((left, right) => left - right);
}

function sideShowsAsymptoticGrowth(expression, angle, center, step, direction, enabled) {
  if (!enabled) {
    return false;
  }

  const offsets = [step / 2, step / 4, step / 10, step / 20].filter((offset) => offset > 1e-4);
  const values = offsets
    .map((offset) => evaluateGraphAnalysisValue(expression, center + (direction * offset), angle))
    .filter(Number.isFinite);

  if (values.length < 2) {
    return false;
  }

  const magnitudes = values.map((value) => Math.abs(value));
  const finalMagnitude = magnitudes[magnitudes.length - 1];
  const initialMagnitude = magnitudes[0];
  const monotoneGrowth = magnitudes.every((value, index) => index === 0 || value >= magnitudes[index - 1] - 1e-6);

  return monotoneGrowth && finalMagnitude >= 2 && (finalMagnitude >= initialMagnitude * 1.5 || finalMagnitude - initialMagnitude >= 0.75);
}

function classifyGraphProbeTrend(values) {
  if (values.length < 3) {
    return null;
  }

  let increasing = true;
  let decreasing = true;
  for (let index = 1; index < values.length; index += 1) {
    if (values[index] < values[index - 1] - 1e-3) {
      increasing = false;
    }
    if (values[index] > values[index - 1] + 1e-3) {
      decreasing = false;
    }
  }

  if (increasing) {
    return 'increasing';
  }
  if (decreasing) {
    return 'decreasing';
  }
  return 'mixed';
}

function detectGraphHorizontalAsymptotes(expression, angle) {
  const sides = [
    { label: 'x → −∞', values: [-64, -128, -256, -512], farther: -1024 },
    { label: 'x → ∞', values: [64, 128, 256, 512], farther: 1024 }
  ];
  const asymptotes = [];

  for (const side of sides) {
    const ys = side.values.map((x) => evaluateGraphAnalysisValue(expression, x, angle)).filter(Number.isFinite);
    if (ys.length < 4) {
      continue;
    }

    const magnitudes = ys.map((value) => Math.abs(value));
    const trendsToZero = magnitudes.at(-1) < 0.1 && magnitudes.every((value, index) => index === 0 || value <= magnitudes[index - 1] + 1e-3);
    if (trendsToZero) {
      asymptotes.push({ label: side.label, value: 0 });
      continue;
    }

    const spread = Math.max(...ys) - Math.min(...ys);
    if (spread > 0.1) {
      continue;
    }

    const candidate = ys[ys.length - 1];
    const fartherValue = evaluateGraphAnalysisValue(expression, side.farther, angle);
    if (!Number.isFinite(fartherValue)) {
      continue;
    }

    if (Math.abs(fartherValue - candidate) > Math.max(0.05, Math.abs(candidate) * 0.05)) {
      continue;
    }

    asymptotes.push({ label: side.label, value: (candidate + fartherValue) / 2 });
  }

  if (!asymptotes.length) {
    return [];
  }

  if (asymptotes.length === 2 && Math.abs(asymptotes[0].value - asymptotes[1].value) <= 0.25) {
    return [formatGraphEquality('y', (asymptotes[0].value + asymptotes[1].value) / 2)];
  }

  return asymptotes.map((item) => `${formatGraphEquality('y', item.value)} as ${item.label}`);
}

function detectGraphObliqueAsymptotes(expression, angle, hasHorizontalAsymptote) {
  if (hasHorizontalAsymptote) {
    return [];
  }

  const sides = [
    { label: 'x → −∞', values: [-256, -128, -64] },
    { label: 'x → ∞', values: [64, 128, 256] }
  ];
  const lines = [];

  for (const side of sides) {
    const [x1, x2, x3] = side.values;
    const y1 = evaluateGraphAnalysisValue(expression, x1, angle);
    const y2 = evaluateGraphAnalysisValue(expression, x2, angle);
    const y3 = evaluateGraphAnalysisValue(expression, x3, angle);

    if (![y1, y2, y3].every(Number.isFinite)) {
      continue;
    }

    const slopeA = (y1 - y2) / (x1 - x2);
    const slopeB = (y2 - y3) / (x2 - x3);
    if (!Number.isFinite(slopeA) || !Number.isFinite(slopeB) || Math.abs(slopeA - slopeB) > 0.2 || Math.abs(slopeA) < 0.05) {
      continue;
    }

    const interceptA = y1 - (slopeA * x1);
    const interceptB = y2 - (slopeA * x2);
    if (Math.abs(interceptA - interceptB) > 1.5) {
      continue;
    }

    const intercept = (interceptA + interceptB) / 2;
    const fartherX = side.label.includes('−') ? -512 : 512;
    const fartherY = evaluateGraphAnalysisValue(expression, fartherX, angle);
    if (!Number.isFinite(fartherY)) {
      continue;
    }

    const fartherResidual = Math.abs(fartherY - ((slopeA * fartherX) + intercept));
    if (fartherResidual > Math.max(0.5, Math.abs(fartherY) * 0.05)) {
      continue;
    }

    lines.push(`${formatGraphLine(slopeA, intercept)} as ${side.label}`);
  }

  return lines;
}

function detectGraphParity(expression, angle) {
  let even = true;
  let odd = true;
  let comparisons = 0;

  for (let x = 1; x <= 16; x += 1) {
    const left = evaluateGraphAnalysisValue(expression, x, angle);
    const right = evaluateGraphAnalysisValue(expression, -x, angle);
    if (!Number.isFinite(left) || !Number.isFinite(right)) {
      continue;
    }

    comparisons += 1;
    if (Math.abs(left - right) > 1e-3) {
      even = false;
    }
    if (Math.abs(left + right) > 1e-3) {
      odd = false;
    }
  }

  if (!comparisons) {
    return GRAPH_ANALYSIS_STRINGS.parityUnknown;
  }
  if (even) {
    return GRAPH_ANALYSIS_STRINGS.parityEven;
  }
  if (odd) {
    return GRAPH_ANALYSIS_STRINGS.parityOdd;
  }
  return GRAPH_ANALYSIS_STRINGS.parityNeither;
}

function detectGraphPeriodicity(expression, angle) {
  if (!/\b(?:sin|cos|tan|sec|csc|cot)\(/.test(expression)) {
    return null;
  }

  const candidatePeriods = angle === 'DEG'
    ? [360, 180]
    : angle === 'GRAD'
      ? [400, 200]
      : [2 * Math.PI, Math.PI];

  for (const period of candidatePeriods) {
    let matches = 0;
    let total = 0;

    for (let x = -6; x <= 6; x += 1) {
      const left = evaluateGraphAnalysisValue(expression, x, angle);
      const right = evaluateGraphAnalysisValue(expression, x + period, angle);
      if (!Number.isFinite(left) || !Number.isFinite(right)) {
        continue;
      }
      total += 1;
      if (Math.abs(left - right) <= 1e-3) {
        matches += 1;
      }
    }

    if (total >= 6 && matches / total >= 0.85) {
      return formatGraphEquality('T', period);
    }
  }

  return GRAPH_ANALYSIS_STRINGS.periodicityNotPeriodic;
}

function detectGraphMonotonicity(samples, minima, maxima, domainIntervals, verticalAsymptotes = []) {
  const turningPoints = [...minima, ...maxima].map((point) => point.x).sort((left, right) => left - right);
  const rows = [];

  for (const interval of domainIntervals) {
    const boundary = resolveGraphDomainIntervalBoundary(interval, samples, verticalAsymptotes);
    const intervalStart = interval.startIndex === 0 ? -Infinity : boundary.start.number;
    const intervalEnd = interval.endIndex === samples.length - 1 ? Infinity : boundary.end.number;
    const intervalTurningPoints = turningPoints.filter((point) => point > intervalStart && point < intervalEnd);
    const segmentBoundaries = [
      { value: intervalStart, brace: interval.startIndex === 0 ? '(' : boundary.start.brace },
      ...intervalTurningPoints.map((point) => ({ value: point, brace: ')' })),
      { value: intervalEnd, brace: interval.endIndex === samples.length - 1 ? ')' : boundary.end.brace }
    ];

    for (let index = 0; index < segmentBoundaries.length - 1; index += 1) {
      const start = segmentBoundaries[index];
      const end = segmentBoundaries[index + 1];
      const startBrace = index === 0 ? start.brace : '(';
      const endBrace = index === segmentBoundaries.length - 2 ? end.brace : ')';
      const segment = samples.filter((sample) => {
        if (!Number.isFinite(sample.y)) {
          return false;
        }
        const afterStart = startBrace === '[' ? sample.x >= start.value : sample.x > start.value;
        const beforeEnd = endBrace === ']' ? sample.x <= end.value : sample.x < end.value;
        return afterStart && beforeEnd;
      });

      if (segment.length < 2) {
        continue;
      }

      const direction = getGraphSegmentDirection(segment);
      rows.push({
        expression: formatGraphInterval(start.value, end.value, startBrace, endBrace),
        direction
      });
    }
  }

  return rows;
}

function getGraphSegmentDirection(segment) {
  let increasing = true;
  let decreasing = true;
  let hasDelta = false;

  for (let index = 1; index < segment.length; index += 1) {
    const delta = segment[index].y - segment[index - 1].y;
    if (Math.abs(delta) <= 1e-3) {
      continue;
    }

    hasDelta = true;
    if (delta < 0) {
      increasing = false;
    }
    if (delta > 0) {
      decreasing = false;
    }
  }

  if (!hasDelta || (increasing && decreasing)) {
    return GRAPH_ANALYSIS_STRINGS.monotonicityConstant;
  }
  if (increasing) {
    return GRAPH_ANALYSIS_STRINGS.monotonicityIncreasing;
  }
  if (decreasing) {
    return GRAPH_ANALYSIS_STRINGS.monotonicityDecreasing;
  }
  return GRAPH_ANALYSIS_STRINGS.monotonicityUnknown;
}

function formatGraphInterval(start, end, startBrace = '(', endBrace = ')') {
  const startText = typeof start === 'string'
    ? start
    : Number.isFinite(start)
      ? formatGraphAnalysisNumber(start)
      : '-∞';
  const endText = typeof end === 'string'
    ? end
    : Number.isFinite(end)
      ? formatGraphAnalysisNumber(end)
      : '∞';
  return `${startBrace}${startText}, ${endText}${endBrace}`;
}

function formatGraphEquality(symbol, value) {
  const exact = isNearlyInteger(value, 1e-8);
  const operator = exact ? '=' : '≈';
  return `${symbol} ${operator} ${formatGraphAnalysisNumber(value)}`;
}

function formatGraphPoint(x, y) {
  return `(${formatGraphAnalysisNumber(x)}, ${formatGraphAnalysisNumber(y)})`;
}

function formatGraphLine(slope, intercept) {
  const slopeText = isNearlyInteger(slope, 1e-8) ? formatGraphAnalysisNumber(slope) : formatGraphAnalysisNumber(slope);
  const interceptText = formatGraphAnalysisNumber(Math.abs(intercept));

  if (Math.abs(intercept) <= 1e-8) {
    return `y ≈ ${slopeText}x`;
  }

  return `y ≈ ${slopeText}x ${intercept >= 0 ? '+' : '−'} ${interceptText}`;
}

function formatGraphAnalysisNumber(value) {
  const normalized = Math.abs(value) <= 1e-10 ? 0 : value;
  return formatNumber(Number(normalized.toFixed(8)));
}

function isNearlyInteger(value, tolerance = 1e-8) {
  return Math.abs(value - Math.round(value)) <= tolerance;
}

function pushUniqueApproximateValue(values, nextValue, tolerance) {
  if (values.some((value) => Math.abs(value - nextValue) <= tolerance)) {
    return;
  }
  values.push(nextValue);
}

function pushUniqueApproximatePoint(points, nextPoint, tolerance) {
  if (points.some((point) => Math.abs(point.x - nextPoint.x) <= tolerance)) {
    return;
  }
  points.push(nextPoint);
}

function getGraphPalette() {
  return getGraphPaletteForSelection(state.graphing.theme, document.documentElement.dataset.theme);
}

function drawAxisDecorations(ctx, width, height, xAxisY, yAxisX, toScreenX, toScreenY, xMin, xMax, yMin, yMax, labelColor) {
  ctx.fillStyle = labelColor;
  ctx.strokeStyle = labelColor;
  ctx.font = 'italic 12px "Calculator UI", "Segoe UI", sans-serif';

  if (xAxisY >= 0 && xAxisY <= height) {
    ctx.beginPath();
    ctx.moveTo(width - 8, xAxisY - 5);
    ctx.lineTo(width, xAxisY);
    ctx.lineTo(width - 8, xAxisY + 5);
    ctx.stroke();
    ctx.fillText('x', width - 10, Math.min(height - 6, xAxisY + 16));
  }

  if (yAxisX >= 0 && yAxisX <= width) {
    ctx.beginPath();
    ctx.moveTo(yAxisX - 5, 8);
    ctx.lineTo(yAxisX, 0);
    ctx.lineTo(yAxisX + 5, 8);
    ctx.stroke();
    ctx.fillText('y', Math.max(6, yAxisX - 14), 12);
  }

  ctx.font = 'italic 11px "Calculator UI", "Segoe UI", sans-serif';
  for (let x = Math.ceil(xMin / 5) * 5; x <= xMax; x += 5) {
    if (x === 0) {
      continue;
    }
    const screenX = toScreenX(x);
    if (screenX < 18 || screenX > width - 18) {
      continue;
    }
    ctx.fillText(String(x), screenX - 7, Math.min(height - 8, xAxisY + 16));
  }

  for (let y = Math.ceil(yMin / 5) * 5; y <= yMax; y += 5) {
    if (y === 0) {
      continue;
    }
    const screenY = toScreenY(y);
    if (screenY < 14 || screenY > height - 10) {
      continue;
    }
    ctx.fillText(String(y), Math.max(4, yAxisX - 18), screenY + 4);
  }

  if (xAxisY >= 0 && xAxisY <= height && yAxisX >= 0 && yAxisX <= width) {
    ctx.fillText('0', yAxisX - 10, xAxisY + 15);
  }
}
