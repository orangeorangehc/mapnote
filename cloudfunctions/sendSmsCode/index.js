/**
 * cloudfunctions/sendSmsCode/index.js - 发送短信验证码云函数
 * 
 * 功能说明：
 * 1. 生成6位随机验证码
 * 2. 将验证码保存到数据库（5分钟有效期）
 * 3. 调用腾讯云SMS服务发送验证码
 * 4. 支持开发环境模拟发送（方便测试）
 */
const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()

/**
 * 生成6位随机验证码
 */
function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

/**
 * 发送短信验证码（使用腾讯云SMS）
 * 注意：需要先在腾讯云控制台配置SMS服务
 */
async function sendSms(phone, code) {
  // 这里使用腾讯云SMS服务
  // 需要配置：SecretId, SecretKey, SmsSdkAppId, TemplateId, SignName
  // 由于需要配置腾讯云密钥，这里提供一个示例实现
  
  // 方式1：使用腾讯云SDK（需要安装依赖）
  // const tencentcloud = require('tencentcloud-sdk-nodejs')
  // const smsClient = tencentcloud.sms.v20210111.Client({
  //   credential: {
  //     secretId: process.env.TENCENT_SECRET_ID,
  //     secretKey: process.env.TENCENT_SECRET_KEY,
  //   },
  //   region: 'ap-guangzhou',
  // })
  // 
  // const params = {
  //   PhoneNumberSet: [phone],
  //   SmsSdkAppId: process.env.SMS_SDK_APP_ID,
  //   TemplateId: process.env.SMS_TEMPLATE_ID,
  //   SignName: process.env.SMS_SIGN_NAME,
  //   TemplateParamSet: [code, '5'] // 验证码和有效期（分钟）
  // }
  // 
  // return await smsClient.SendSms(params)

  // 方式2：使用HTTP请求调用腾讯云API（推荐，无需额外依赖）
  const crypto = require('crypto')
  const https = require('https')
  
  const secretId = process.env.TENCENT_SECRET_ID || ''
  const secretKey = process.env.TENCENT_SECRET_KEY || ''
  const smsSdkAppId = process.env.SMS_SDK_APP_ID || ''
  const templateId = process.env.SMS_TEMPLATE_ID || ''
  const signName = process.env.SMS_SIGN_NAME || ''
  
  // 如果没有配置，返回模拟成功（开发环境）
  if (!secretId || !secretKey) {
    console.log(`[开发模式] 模拟发送短信到 ${phone}，验证码：${code}`)
    return { SendStatusSet: [{ Code: 'Ok', Message: 'send success' }] }
  }
  
  // 腾讯云API参数
  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = Math.floor(Math.random() * 1000000)
  const action = 'SendSms'
  const version = '2021-01-11'
  const region = 'ap-guangzhou'
  
  // 构建请求参数
  const params = {
    PhoneNumberSet: [phone],
    SmsSdkAppId: smsSdkAppId,
    TemplateId: templateId,
    SignName: signName,
    TemplateParamSet: [code, '5'] // 验证码和有效期（分钟）
  }
  
  // 构建签名字符串
  const paramStr = JSON.stringify(params)
  const signString = `POSTsms.tencentcloudapi.com/?Action=${action}&Nonce=${nonce}&Region=${region}&SecretId=${secretId}&Timestamp=${timestamp}&Version=${version}`
  
  // 计算签名
  const signature = crypto
    .createHmac('sha256', secretKey)
    .update(signString)
    .digest('base64')
  
  // 构建请求体
  const requestBody = JSON.stringify({
    Action: action,
    Version: version,
    Region: region,
    Timestamp: timestamp,
    Nonce: nonce,
    SecretId: secretId,
    Signature: signature,
    ...params
  })
  
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'sms.tencentcloudapi.com',
      port: 443,
      path: '/',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(requestBody)
      }
    }
    
    const req = https.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => {
        data += chunk
      })
      res.on('end', () => {
        try {
          const result = JSON.parse(data)
          if (result.Response && result.Response.Error) {
            reject(new Error(result.Response.Error.Message))
          } else {
            resolve(result.Response)
          }
        } catch (err) {
          reject(err)
        }
      })
    })
    
    req.on('error', reject)
    req.write(requestBody)
    req.end()
  })
}

exports.main = async (event, context) => {
  const { phone, type = 'register' } = event
  
  // 验证手机号格式
  if (!/^1[3-9]\d{9}$/.test(phone)) {
    return {
      success: false,
      message: '手机号格式不正确'
    }
  }
  
  try {
    // 生成验证码
    const code = generateCode()
    const expireTime = Date.now() + 5 * 60 * 1000 // 5分钟有效期
    
    // 保存验证码到数据库（用于验证）
    await db.collection('sms_codes').add({
      data: {
        phone,
        code,
        type,
        expireTime,
        createdAt: db.serverDate(),
        used: false
      }
    })
    
    // 发送短信
    const smsResult = await sendSms(phone, code)
    
    // 检查发送结果
    if (smsResult && smsResult.SendStatusSet && smsResult.SendStatusSet[0]) {
      const status = smsResult.SendStatusSet[0]
      if (status.Code === 'Ok') {
        return {
          success: true,
          message: '验证码发送成功',
          // 开发环境返回验证码（方便测试）
          code: process.env.NODE_ENV === 'development' ? code : undefined
        }
      } else {
        return {
          success: false,
          message: status.Message || '发送失败'
        }
      }
    }
    
    return {
      success: true,
      message: '验证码发送成功',
      code: process.env.NODE_ENV === 'development' ? code : undefined
    }
  } catch (err) {
    console.error('发送短信失败:', err)
    return {
      success: false,
      message: err.message || '发送失败，请稍后重试'
    }
  }
}

