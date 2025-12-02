/**
 * utils/util.js - 工具函数库
 * 
 * 提供通用的工具函数，如时间格式化等
 */

/**
 * 格式化日期时间为字符串
 * 格式：YYYY/MM/DD HH:mm:ss
 * @param {Date} date - 要格式化的日期对象
 * @returns {String} 格式化后的时间字符串
 */
const formatTime = date => {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = date.getHours()
  const minute = date.getMinutes()
  const second = date.getSeconds()

  return `${[year, month, day].map(formatNumber).join('/')} ${[hour, minute, second].map(formatNumber).join(':')}`
}

/**
 * 格式化数字，确保两位数显示（不足两位前面补0）
 * @param {Number} n - 要格式化的数字
 * @returns {String} 格式化后的字符串
 */
const formatNumber = n => {
  n = n.toString()
  return n[1] ? n : `0${n}`
}

module.exports = {
  formatTime
}
