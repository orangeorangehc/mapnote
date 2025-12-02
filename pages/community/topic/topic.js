/**
 * pages/community/topic/topic.js - 话题详情页面
 * 
 * 功能说明：
 * 1. 显示特定话题下的所有帖子
 * 2. 支持下拉刷新和上拉加载更多
 * 3. 发布新帖子到该话题
 * 4. 从云数据库和本地存储加载帖子数据
 */
const dbUtils = require('../../../utils/db')

Page({
  data: {
    topicTitle: '',
    topicDesc: '',
    topicHash: '',
    posts: [],
    topicName: '' // 保存话题名称用于刷新
  },
  onLoad(options) {
    const { title = '主题讨论', desc = '', hash = '' } = options || {}
    const decodedTitle = decodeURIComponent(title)
    const topicName = decodedTitle.replace(/^#/, '') // 移除开头的#号
    
    this.setData({
      topicTitle: decodedTitle,
      topicDesc: decodeURIComponent(desc),
      topicHash: decodeURIComponent(hash),
      topicName: topicName
    })
    wx.setNavigationBarTitle({ title: decodedTitle })
    
    // 随机加载该话题的帖子
    this.loadRandomTopicPosts(topicName)
  },
  // 随机加载该话题的帖子
  async loadRandomTopicPosts(topicName) {
    const topicKey = (topicName || '').toLowerCase()
    try {
      let posts = []

      // 1. 优先从云数据库按标签获取帖子
      if (dbUtils.isCloudAvailable() && topicKey) {
        const cloudPosts = await dbUtils.posts.getByTag(topicName)
        if (Array.isArray(cloudPosts) && cloudPosts.length > 0) {
          posts = posts.concat(
            cloudPosts.map(p => ({
              ...p,
              id: p._id || p.id
            }))
          )
        }
      }

      // 2. 从本地存储获取对应话题的帖子（兼容旧数据）
        const topicPosts = wx.getStorageSync('topicPosts') || {}
      let localPosts = topicPosts[topicKey] || topicPosts[topicName] || []
        
        // 如果该话题没有帖子，尝试从所有帖子中筛选包含该话题标签的帖子
      if (!localPosts || localPosts.length === 0) {
          // 收集所有话题的所有帖子
          let allPosts = []
          for (const key in topicPosts) {
            const topicPostsList = topicPosts[key] || []
            allPosts = allPosts.concat(topicPostsList)
          }
          
          // 筛选包含该话题标签的帖子
        localPosts = allPosts.filter(post => {
            const tags = post.tags || []
            return tags.some(tag => tag.toLowerCase() === topicKey)
          })
        }
        
      posts = posts.concat(localPosts)

      // 3. 去重
      const seen = new Set()
      const mergedPosts = []
      posts.forEach(post => {
        const pid = post && (post.id || post._id)
        if (post && pid && !seen.has(pid)) {
          seen.add(pid)
          mergedPosts.push({
            ...post,
            id: pid
          })
        }
      })

      // 4. 获取所有帖子的本地评论数映射（仅兼容老数据）
        const postComments = wx.getStorageSync('postComments') || {}
        
      // 5. 获取当前用户信息
        const userSession = wx.getStorageSync('userSession') || {}
        const profile = wx.getStorageSync('userProfile') || {}
        const currentUser = profile.nickName || ''
        const currentUserId = userSession.phone || profile.nickName || ''
        
      // 6. 格式化帖子数据
      const formattedPosts = mergedPosts.map(post => {
        const pid = post.id || post._id
        // 获取该帖子的评论数：优先用云端 posts 文档里的 comments 字段
        const comments = pid ? (postComments[pid] || []) : []
        const localCommentsCount = comments.length
        const commentsCount =
          typeof post.comments === 'number'
            ? post.comments
            : (post.commentsCount || localCommentsCount || 0)
          
          // 判断是否是当前用户的帖子
        const isMine =
          post.author === currentUser ||
          post.userId === currentUserId ||
          post.userPhone === (userSession.phone || '')
          
          return {
            ...post,
          id: pid,
            time: this.formatTime(post.createdAt || post.time),
            // 确保 images 数组存在
            images: post.images || (post.image ? [post.image] : []),
            // 确保 content 存在
            content: post.content || post.mood || '',
            // 确保评论数存在
          comments: commentsCount,
          commentsCount,
            // 标记是否是当前用户的帖子
            isMine: isMine,
            // 确保 userPhone 字段存在（兼容 userId 和旧数据）
            userPhone: post.userPhone || post.userId || ''
          }
        })
        
      // 7. 随机打乱并选择帖子
        const shuffled = this.shuffleArray([...formattedPosts])
        const randomPosts = shuffled.slice(0, Math.min(12, shuffled.length))
        
        if (randomPosts.length > 0) {
          this.setData({ posts: randomPosts })
        return randomPosts
        } else {
          // 如果没有帖子，使用示例数据
          const samplePosts = this.buildSamplePosts(topicName)
          this.setData({ posts: samplePosts })
        return samplePosts
        }
      } catch (err) {
        console.error('加载话题帖子失败:', err)
        // 降级：使用示例数据
        const samplePosts = this.buildSamplePosts(topicName)
        this.setData({ posts: samplePosts })
      return samplePosts
      }
  },
  // 随机打乱数组
  shuffleArray(array) {
    const shuffled = [...array]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    return shuffled
  },
  formatTime(timeStr) {
    if (!timeStr) return '刚刚'
    try {
      const now = new Date()
      const postTime = new Date(timeStr)
      const diff = now - postTime
      const minutes = Math.floor(diff / 60000)
      const hours = Math.floor(diff / 3600000)
      const days = Math.floor(diff / 86400000)
      
      if (minutes < 1) return '刚刚'
      if (minutes < 60) return `${minutes}分钟前`
      if (hours < 24) return `${hours}小时前`
      if (days < 7) return `${days}天前`
      return postTime.toLocaleDateString()
    } catch (err) {
      return '刚刚'
    }
  },
  onShow() {
    // 刷新帖子列表，确保显示最新发布的帖子
    const topicName = this.data.topicName
    if (topicName) {
      this.loadRandomTopicPosts(topicName)
    }
  },
  // 下拉刷新
  onPullDownRefresh() {
    const topicName = this.data.topicName
    if (topicName) {
      this.loadRandomTopicPosts(topicName).then(() => {
        wx.stopPullDownRefresh()
      }).catch(() => {
        wx.stopPullDownRefresh()
      })
    } else {
      wx.stopPullDownRefresh()
    }
  },
  // 上拉加载更多（随机刷新）
  onReachBottom() {
    wx.showLoading({ title: '刷新中...' })
    const topicName = this.data.topicName
    if (topicName) {
      this.loadRandomTopicPosts(topicName).then(() => {
        wx.hideLoading()
        wx.showToast({ title: '刷新成功', icon: 'success', duration: 1000 })
      }).catch(() => {
        wx.hideLoading()
      })
    } else {
      wx.hideLoading()
    }
  },
  likePost(e) {
    const { id } = e.currentTarget.dataset
    const posts = this.data.posts.map(item => {
      if (item.id === id) {
        return { ...item, likes: item.likes + 1 }
      }
      return item
    })
    this.setData({ posts })
  },
  buildSamplePosts(rawTitle) {
    const title = decodeURIComponent(rawTitle || '')
    if (title.includes('夜爬') || title.includes('夜间')) {
      return [
        {
          id: 'topic-post-1',
          author: '夜行人',
          avatar: 'https://picsum.photos/seed/topic-night1/80/80',
          content: '夜爬梧桐山，山顶的风混着城市灯海，很安静也很浪漫。',
          time: '15分钟前',
          likes: 61,
          comments: 8,
          commentsCount: 8,
          images: ['https://picsum.photos/seed/night1/400/260']
        },
        {
          id: 'topic-post-2',
          author: '月色旅客',
          avatar: 'https://picsum.photos/seed/topic-night2/80/80',
          content: '记得带头灯和保暖，凌晨的山林湿气重，但是看到星空瞬间值得。',
          time: '2小时前',
          likes: 74,
          comments: 12,
          commentsCount: 12,
          images: ['https://picsum.photos/seed/night2/400/260']
        }
      ]
    }
    if (title.includes('CityWalk') || title.includes('国潮')) {
      return [
        {
          id: 'topic-post-3',
          author: '巷尾拾光',
          avatar: 'https://picsum.photos/seed/topic-city1/80/80',
          content: '路线分享：上新街-洛阳桥-潮玩市集，沿途壁画超有国潮感。',
          time: '20分钟前',
          likes: 52,
          comments: 6,
          commentsCount: 6,
          images: ['https://picsum.photos/seed/city1/400/260']
        },
        {
          id: 'topic-post-4',
          author: '旧城温度',
          avatar: 'https://picsum.photos/seed/topic-city2/80/80',
          content: '建议下午五点出发，街区灯光亮起时特别适合拍人文大片。',
          time: '昨天',
          likes: 68,
          comments: 9,
          commentsCount: 9,
          images: ['https://picsum.photos/seed/city2/400/260']
        }
      ]
    }
    if (title.includes('亲子')) {
      return [
        {
          id: 'topic-post-5',
          author: '熊爸在路上',
          avatar: 'https://picsum.photos/seed/topic-family1/80/80',
          content: '推荐溪谷自然营，小朋友可以自己捉昆虫、搭帐篷，安全范围内很放心。',
          time: '1小时前',
          likes: 83,
          comments: 15,
          commentsCount: 15,
          images: ['https://picsum.photos/seed/family1/400/260']
        },
        {
          id: 'topic-post-6',
          author: '云朵妈妈',
          avatar: 'https://picsum.photos/seed/topic-family2/80/80',
          content: '准备小望远镜！夜晚一起找星座，孩子兴奋到睡不着。',
          time: '昨晚',
          likes: 57,
          comments: 11,
          commentsCount: 11,
          images: ['https://picsum.photos/seed/family2/400/260']
        }
      ]
    }
    return [
      {
        id: 'topic-post-7',
        author: '拾光旅者',
        avatar: 'https://picsum.photos/seed/topic1/80/80',
        content: '黄昏把整个城市染成橙色，真的好想永远待在这个瞬间。',
        time: '10分钟前',
        likes: 48,
        comments: 5,
        commentsCount: 5,
        images: ['https://picsum.photos/seed/default1/400/260']
      },
      {
        id: 'topic-post-8',
        author: '旅居山谷',
        avatar: 'https://picsum.photos/seed/topic2/80/80',
        content: '和朋友在山顶煮咖啡看夕阳，风吹过的时候能听到云在说话。',
        time: '1小时前',
        likes: 95,
        comments: 18,
        commentsCount: 18,
        images: ['https://picsum.photos/seed/default2/400/260']
      }
    ]
  },
  handleAddClick() {
    // 传递话题名称参数，用于自动添加标签
    const topicName = this.data.topicName
    if (topicName) {
      wx.navigateTo({ url: `/pages/publish/publish?topic=${encodeURIComponent(topicName)}` })
    } else {
      wx.navigateTo({ url: '/pages/publish/publish' })
    }
  },
  openPost(e) {
    const { id } = e.currentTarget.dataset
    wx.navigateTo({ url: `/pages/post-detail/post-detail?id=${id}` })
  },
  // 删除帖子
  deletePost(e) {
    const { id } = e.currentTarget.dataset
    if (!id) return
    
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条帖子吗？删除后不可恢复。',
      confirmText: '删除',
      confirmColor: '#ff4757',
      success: (res) => {
        if (res.confirm) {
          try {
            // 从 topicPosts 中删除
            const topicPosts = wx.getStorageSync('topicPosts') || {}
            for (const topicName in topicPosts) {
              topicPosts[topicName] = topicPosts[topicName].filter(post => post.id !== id)
            }
            wx.setStorageSync('topicPosts', topicPosts)
            
            // 从 userAccount.posts 中删除
            const account = wx.getStorageSync('userAccount') || {}
            if (account.posts) {
              account.posts = account.posts.filter(post => post.id !== id)
              wx.setStorageSync('userAccount', account)
            }
            
            // 删除该帖子的评论
            const postComments = wx.getStorageSync('postComments') || {}
            if (postComments[id]) {
              delete postComments[id]
              wx.setStorageSync('postComments', postComments)
            }
            
            // 更新显示
            const posts = this.data.posts.filter(post => post.id !== id)
            this.setData({ posts })
            
            wx.showToast({ title: '删除成功', icon: 'success' })
          } catch (err) {
            console.error('删除帖子失败:', err)
            wx.showToast({ title: '删除失败', icon: 'none' })
          }
        }
      }
    })
  }
})

