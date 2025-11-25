const mockPosts = [
  {
    id: 'post-1',
    author: '海风与鹿',
    avatar: 'https://picsum.photos/seed/community1/80/80',
    time: '2小时前',
    spot: '云隐茶山',
    mood: '清晨雾气弥漫，茶香刚刚唤醒山谷。',
    tags: ['徒步', '晨雾'],
    images: [
      'https://picsum.photos/seed/community1a/400/260',
      'https://picsum.photos/seed/community1b/400/260'
    ],
    likes: 124,
    comments: 23
  },
  {
    id: 'post-2',
    author: '星野旅人',
    avatar: 'https://picsum.photos/seed/community2/80/80',
    time: '昨天',
    spot: '星幕美术馆',
    mood: '沉浸式光影展，仿佛漫步星河。',
    tags: ['光影', '打卡'],
    images: ['https://picsum.photos/seed/community2a/400/260'],
    likes: 98,
    comments: 14
  }
]

const mockRankings = [
  {
    id: 'rank-1',
    name: '旅居海燕',
    avatar: 'https://picsum.photos/seed/rank1/80/80',
    city: '厦门',
    distance: 48,
    score: 632
  },
  {
    id: 'rank-2',
    name: '山谷回声',
    avatar: 'https://picsum.photos/seed/rank2/80/80',
    city: '成都',
    distance: 35,
    score: 580
  },
  {
    id: 'rank-3',
    name: '北纬45°',
    avatar: 'https://picsum.photos/seed/rank3/80/80',
    city: '哈尔滨',
    distance: 62,
    score: 542
  }
]

const mockTopics = [
  {
    id: 'topic-1',
    title: '夜爬计划',
    desc: '寻找夜间可赏星的宝藏山峰',
    joined: 326
  },
  {
    id: 'topic-2',
    title: '国潮CityWalk',
    desc: '老街巷的文化打卡线路',
    joined: 289
  },
  {
    id: 'topic-3',
    title: '亲子自然营',
    desc: '分享孩子喜欢的自然课堂',
    joined: 174
  }
]

Page({
  data: {
    posts: [],
    rankings: [],
    topics: [],
    highlight: {
      title: '今日主题 · 日落',
      desc: '分享你见过最美的日落色卡',
      hash: '#Sunset'
    }
  },
  onLoad() {
    this.setData({
      posts: mockPosts,
      rankings: mockRankings,
      topics: mockTopics
    })
  },
  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().updateSelected(2)
    }
  },
  openPost(e) {
    const { id } = e.currentTarget.dataset
    wx.showToast({ title: `帖子 ${id} 敬请期待`, icon: 'none' })
  },
  openHighlight() {
    wx.showToast({ title: '主题征集开发中', icon: 'none' })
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
  openRank(e) {
    const { id } = e.currentTarget.dataset
    const target = this.data.rankings.find(item => item.id === id)
    wx.showToast({ title: `${target?.name || '旅人'}冲榜中`, icon: 'none' })
  },
  openTopic(e) {
    const { id } = e.currentTarget.dataset
    const target = this.data.topics.find(item => item.id === id)
    wx.showToast({ title: `加入 ${target?.title || ''}`, icon: 'none' })
  }
})

