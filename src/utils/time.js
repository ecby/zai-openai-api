const config = require('../config');

/**
 * 获取本地时区的时间戳（毫秒）
 */
function getTimestampMillis() {
  return Date.now();
}

/**
 * 获取时区偏移（分钟）
 * @returns {number} 时区偏移分钟数
 */
function getTimezoneOffset() {
  return new Date().getTimezoneOffset();
}

/**
 * 获取当前时区名称
 * @param {string} timezone - 默认时区
 * @returns {string} 时区名称
 */
function getCurrentTimezone(timezone = 'Asia/Shanghai') {
  if (timezone) {
    return timezone;
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * 计算指定时区相对于UTC的偏移量（分钟）
 * @param {Date} date - 日期对象
 * @param {string} timezone - 时区名称
 * @returns {number} 偏移分钟数
 */
function getTimezoneOffsetForZone(date, timezone) {
  // 创建两个日期格式化器
  const utcFormatter = new Intl.DateTimeFormat('en', {
    timeZone: 'UTC',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false
  });

  const localFormatter = new Intl.DateTimeFormat('en', {
    timeZone: timezone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false
  });

  // 格式化同一个时间点的UTC和本地时间
  const utcTime = utcFormatter.format(date);
  const localTime = localFormatter.format(date);

  // 解析时间字符串为Date对象进行比较
  const utcDate = new Date(utcTime);
  const localDate = new Date(localTime);

  // 计算分钟差
  return Math.round((localDate.getTime() - utcDate.getTime()) / (1000 * 60));
}

/**
 * 格式化时区偏移为字符串
 * @param {number} offsetMinutes - 偏移分钟数
 * @returns {string} 格式：±HH:mm
 */
function formatTimezoneOffset(offsetMinutes) {
  const offsetHours = Math.floor(Math.abs(offsetMinutes) / 60);
  const offsetMins = Math.abs(offsetMinutes) % 60;
  const offsetSign = offsetMinutes >= 0 ? '+' : '-';
  return `${offsetSign}${String(offsetHours).padStart(2, '0')}:${String(offsetMins).padStart(2, '0')}`;
}

/**
 * 格式化为本地时区的ISO时间字符串
 * @param {Date} date - 可选，默认为当前时间
 * @returns {string} 本地时区的时间字符串
 */
function formatLocalTime(date = new Date()) {
  // 使用sv-SE locale格式化为YYYY-MM-DD HH:mm:ss格式
  const localDateStr = date.toLocaleString("sv-SE", {timeZone: config.timezone});

  // 计算时区偏移
  const offset = getTimezoneOffsetForZone(date, config.timezone);
  const offsetString = formatTimezoneOffset(offset);

  return localDateStr.replace(' ', 'T') + '.000' + offsetString;
}

/**
 * 获取本地时区的详细ISO时间字符串（包含毫秒和时区偏移）
 * @param {Date} date - 可选，默认为当前时间
 * @returns {string} 格式：YYYY-MM-DDTHH:mm:ss.sss±HH:mm
 */
function getLocalTimeISO(date = new Date()) {
  // 获取指定时区的时间部分
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  const parts = formatter.formatToParts(date);
  const partsMap = {};
  parts.forEach(part => {
    partsMap[part.type] = part.value;
  });

  // 构建基本时间字符串
  const timeStr = `${partsMap.year}-${partsMap.month}-${partsMap.day}T${partsMap.hour}:${partsMap.minute}:${partsMap.second}`;

  // 添加毫秒（从原始date对象获取，但需要转换到目标时区）
  const ms = String(date.getMilliseconds()).padStart(3, '0');

  // 计算时区偏移
  const offset = getTimezoneOffsetForZone(date, config.timezone);
  const offsetString = formatTimezoneOffset(offset);

  return `${timeStr}.${ms}${offsetString}`;
}

/**
 * 获取当前日期字符串
 * @returns {string} 格式：YYYY-MM-DD
 */
function getCurrentDate() {
  return formatLocalTime().slice(0, 10);
}

/**
 * 获取当前时间字符串
 * @returns {string} 格式：HH:mm:ss
 */
function getCurrentTime() {
  return formatLocalTime().slice(11, 19);
}

/**
 * 获取当前日期时间字符串（不含毫秒和时区）
 * @returns {string} 格式：YYYY-MM-DD HH:mm:ss
 */
function getCurrentDateTime() {
  return formatLocalTime()
    .replace("T", " ")
    .replace(/\.\d{3}[+-]\d{2}:\d{2}$/, "");
}

/**
 * 获取当前星期几
 * @returns {string} 星期几的英文名称
 */
function getCurrentWeekday() {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: config.timezone
  });
}

/**
 * 获取Unix时间戳（秒）
 * @param {Date} date - 可选，默认为当前时间
 * @returns {number} Unix时间戳（秒）
 */
function getUnixTimestamp(date = new Date()) {
  return Math.floor(date.getTime() / 1000);
}

/**
 * 获取UTC时间字符串（用于特殊需要UTC的场景）
 * @param {Date} date - 可选，默认为当前时间
 * @returns {string} UTC时间字符串
 */
function getUTCTimeString(date = new Date()) {
  return date.toUTCString();
}

module.exports = {
  getTimestampMillis,
  getTimezoneOffset,
  getCurrentTimezone,
  formatLocalTime,
  getLocalTimeISO,
  getCurrentDate,
  getCurrentTime,
  getCurrentDateTime,
  getCurrentWeekday,
  getUnixTimestamp,
  getUTCTimeString
};