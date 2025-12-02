/**
 * utils/data.js - 默认数据文件
 * 
 * 存储应用的默认数据，包括默认景点列表和默认用户资料
 * 当本地存储和云数据库都没有数据时，使用这些默认数据
 */

/**
 * 默认景点列表
 * 包含景点的基本信息：名称、地址、坐标、图片、评分、评论等
 */
const defaultSpots = [
  {
    id: 'spot-1',
    name: '日光之塔',
    address: '广州市海珠区琶洲大道东100号',
    lat: 23.10229,
    lng: 113.32452,
    snapshot: 'https://picsum.photos/seed/spot1/600/320',
    rating: 4.8,
    review: '“登塔远眺，珠江天际线尽收眼底。”',
    keywords: ['夜景', '江景', '观景台'],
    tags: ['热门', '推荐'],
    stories: 128,
    comments: [
      {
        id: 'c-1',
        user: '风吹麦浪',
        avatar: 'https://picsum.photos/seed/user1/80/80',
        content: '夜景真的好看，建议傍晚来卡日落！',
        recommend: true,
        likes: 23,
        replies: [
          { id: 'r-1', user: '赤霄', content: '赞同！顺便可以看灯光秀。' }
        ],
        images: ['https://picsum.photos/seed/spot1c/300/200']
      }
    ]
  },
  {
    id: 'spot-2',
    name: '云隐茶山',
    address: '杭州市西湖区龙井村18号',
    lat: 30.222,
    lng: 120.125,
    snapshot: 'https://picsum.photos/seed/spot2/600/320',
    rating: 4.6,
    review: '“雾里听山风，看云卷云舒。”',
    keywords: ['茶园', '徒步', '清晨'],
    tags: ['自然', '清新'],
    stories: 86,
    comments: []
  },
  {
    id: 'spot-3',
    name: '星幕美术馆',
    address: '成都市锦江区红星路四段12号',
    lat: 30.658,
    lng: 104.08,
    snapshot: 'https://picsum.photos/seed/spot3/600/320',
    rating: 4.9,
    review: '“沉浸式光影展，适合拍照打卡。”',
    keywords: ['艺术', '展览', '光影'],
    tags: ['网红', '室内'],
    stories: 205,
    comments: []
  }
]

/**
 * 默认用户资料
 * 未登录用户使用的默认头像和昵称
 */
const defaultUserProfile = {
  avatarUrl: 'https://picsum.photos/seed/default-avatar/120/120',
  nickName: '未登录游客'
}

module.exports = {
  defaultSpots,
  defaultUserProfile
}

