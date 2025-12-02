/**
 * cloudfunctions/getOpenId/index.js - 获取用户OpenID云函数
 * 
 * 功能说明：
 * 获取当前用户的微信OpenID、AppID和UnionID
 * 用于标识用户身份和数据库权限控制
 */
const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  
  return {
    openid: wxContext.OPENID,
    appid: wxContext.APPID,
    unionid: wxContext.UNIONID,
  }
}

