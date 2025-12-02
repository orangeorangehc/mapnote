/**
 * cloudfunctions/verifySmsCode/index.js - 验证短信验证码云函数
 * 
 * 功能说明：
 * 1. 验证用户输入的短信验证码是否正确
 * 2. 检查验证码是否过期（5分钟有效期）
 * 3. 验证成功后标记验证码为已使用
 * 4. 支持注册和重置密码两种类型
 */
const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { phone, code, type = 'register' } = event
  
  if (!phone || !code) {
    return {
      success: false,
      message: '参数不完整'
    }
  }
  
  try {
    // 查找验证码记录
    const res = await db.collection('sms_codes')
      .where({
        phone,
        code,
        type,
        used: false
      })
      .orderBy('createdAt', 'desc')
      .limit(1)
      .get()
    
    if (res.data.length === 0) {
      return {
        success: false,
        message: '验证码不正确'
      }
    }
    
    const record = res.data[0]
    
    // 检查是否过期
    if (record.expireTime < Date.now()) {
      return {
        success: false,
        message: '验证码已过期'
      }
    }
    
    // 标记为已使用
    await db.collection('sms_codes').doc(record._id).update({
      data: {
        used: true,
        usedAt: db.serverDate()
      }
    })
    
    return {
      success: true,
      message: '验证成功'
    }
  } catch (err) {
    console.error('验证失败:', err)
    return {
      success: false,
      message: '验证失败，请稍后重试'
    }
  }
}

