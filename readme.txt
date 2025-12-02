本项目是一个旅游景点探索类微信小程序，提供景点浏览、标记、评论、社区互动等功能。

一、根目录文件
-------------
app.js                    - 小程序主入口文件，初始化云开发环境，管理全局数据
app.json                  - 小程序全局配置文件，定义页面路径、窗口样式、TabBar等
app.wxss                  - 小程序全局样式文件
project.config.json       - 项目配置文件
project.private.config.json - 项目私有配置文件
sitemap.json              - 小程序站点地图配置

二、工具类文件（utils目录）
-------------------------
utils/db.js               - 云数据库工具类，封装景点、用户、评论、收藏、标记、打卡、帖子等数据的CRUD操作
utils/data.js             - 默认数据文件，存储默认景点列表和默认用户资料
utils/util.js             - 工具函数库，提供时间格式化等通用工具函数

三、页面文件（pages目录）
-------------------------

3.1 主要功能页面
pages/home/home.js         - 首页（地图页面），显示地图和景点标记，获取用户位置，查看附近景点
pages/community/community.js - 旅人圈页面（社区动态），显示社区帖子列表和话题列表
pages/profile/profile.js   - 个人中心页面，显示用户资料和统计数据

3.2 用户相关页面
pages/login/login.js       - 登录页面，支持手机号密码登录和微信授权
pages/register/register.js - 注册页面，通过手机号和验证码注册新用户
pages/reset/reset.js       - 重置密码页面，通过手机号和验证码重置密码

3.3 景点相关页面
pages/detail/detail.js     - 景点详情页面，显示景点信息、收藏、打卡、评论功能
pages/search/search.js     - 搜索页面，搜索景点（按名称、地址、关键词）
pages/mark/mark.js         - 标记地点页面，在地图上标记新地点或选择已有景点
pages/edit/edit.js         - 编辑景点页面，编辑已有景点的信息

3.4 评论相关页面
pages/comment/comment.js   - 发布评论页面，为景点发布评论和评分
pages/my-comments/my-comments.js - 我的评论页面，显示用户发布的所有评论

3.5 收藏和打卡页面
pages/favorites/favorites.js - 我的收藏页面，显示用户收藏的景点列表
pages/my-check-ins/my-check-ins.js - 我的打卡页面，显示用户的所有打卡记录

3.6 标记相关页面
pages/my-markers/my-markers.js - 我的标记页面，显示用户标记的所有地点

3.7 社区相关页面
pages/publish/publish.js   - 发布帖子页面，发布社区帖子（文字+图片+话题标签）
pages/post-detail/post-detail.js - 帖子详情页面，显示帖子详情、评论、点赞功能
pages/community/topic/topic.js - 话题详情页面，显示特定话题下的所有帖子
pages/my-posts/my-posts.js - 我的帖子页面，显示用户发布的所有帖子

3.8 示例页面（未使用）
pages/index/index.js       - 示例页面，微信小程序默认生成的示例页面
pages/logs/logs.js         - 日志页面，微信小程序默认生成的日志页面

四、自定义组件（custom-tab-bar目录）
----------------------------------
custom-tab-bar/index.js   - 自定义底部导航栏组件，管理三个主要页面的切换

五、云函数（cloudfunctions目录）
-------------------------------
cloudfunctions/getOpenId/index.js - 获取用户OpenID云函数，获取当前用户的微信OpenID
cloudfunctions/sendSmsCode/index.js - 发送短信验证码云函数，生成并发送6位验证码
cloudfunctions/verifySmsCode/index.js - 验证短信验证码云函数，验证用户输入的验证码是否正确

六、资源文件（assets目录）
-------------------------
assets/marker-spot.svg     - 景点标记图标
assets/marker-focus.svg    - 当前位置聚焦图标

七、脚本文件（scripts目录）
-------------------------
scripts/generate_marker_icons.py - Python脚本，用于生成标记图标（可选工具）



