import { useState, useEffect, useCallback } from 'react'
import { useAuthStore } from '@/store/authStore'
import { Sidebar } from '@/components/Sidebar'
import {
  Users,
  Skull,
  Shield,
  Eye,
  MessageCircle,
  Timer,
  Play,
  RotateCcw,
  Trophy,
  AlertTriangle,
  CheckCircle,
  User,
  Ghost,
  Crown,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// 角色类型
type Role = 'werewolf' | 'villager' | 'seer' | 'witch' | 'hunter' | 'guard'

interface Player {
  id: number
  username: string
  nickname: string
  role: Role | null
  avatar: string | null
  alive: boolean
  voted: boolean
}

interface GameState {
  phase: 'waiting' | 'night' | 'day' | 'voting' | 'ended'
  round: number
  timeLeft: number
  winner: 'villagers' | 'werewolves' | null
}

const ROLE_INFO: Record<Role, { name: string; icon: typeof Skull; color: string; description: string }> = {
  werewolf: { name: '狼人', icon: Skull, color: '#ef4444', description: '每晚可以杀死一名玩家' },
  villager: { name: '平民', icon: Users, color: '#6b7280', description: '白天投票找出狼人' },
  seer: { name: '预言家', icon: Eye, color: '#3b82f6', description: '每晚可以查验一名玩家身份' },
  witch: { name: '女巫', icon: Ghost, color: '#a855f7', description: '拥有解药和毒药' },
  hunter: { name: '猎人', icon: Shield, color: '#f97316', description: '死亡时可以开枪带走一人' },
  guard: { name: '守卫', icon: Crown, color: '#22c55e', description: '每晚可以守护一名玩家' },
}

// 游戏规则说明
const GAME_RULES = [
  '🎯 游戏目标：村民需要找出并投票出局所有狼人',
  '🐺 狼人目标：杀死所有村民或神职',
  '🌙 夜晚阶段：狼人杀人、预言家查验、女巫用药、守卫守护',
  '☀️ 白天阶段：所有玩家发言讨论，然后投票出局一人',
  '💀 被投票出局或被狼人杀死的玩家出局并公布身份',
]

export default function GamesPage() {
  const user = useAuthStore((s) => s.user)
  const [players, setPlayers] = useState<Player[]>([])
  const [gameState, setGameState] = useState<GameState>({
    phase: 'waiting',
    round: 1,
    timeLeft: 0,
    winner: null,
  })
  const [myRole, setMyRole] = useState<Role | null>(null)
  const [selectedPlayer, setSelectedPlayer] = useState<number | null>(null)
  const [chatMessages, setChatMessages] = useState<Array<{ user: string; text: string; type: 'public' | 'private' }>>([])
  const [chatInput, setChatInput] = useState('')
  const [showRoleInfo, setShowRoleInfo] = useState(false)
  const [actionResult, setActionResult] = useState('')
  const [nightActions, setNightActions] = useState({
    seerTarget: null as number | null,
    witchHeal: false,
    witchPoison: null as number | null,
    guardTarget: null as number | null,
    werewolfTarget: null as number | null,
  })

  // 添加AI玩家
  const addAIPlayers = useCallback(() => {
    const aiNames = ['狼人猎手', '神秘预言家', '暗夜女巫', '英勇猎人', '忠诚守卫', '智慧村民']
    const newPlayers: Player[] = aiNames.map((name, idx) => ({
      id: idx + 2,
      username: `ai_${idx}`,
      nickname: name,
      role: null,
      avatar: null,
      alive: true,
      voted: false,
    }))
    if (user) {
      newPlayers.unshift({
        id: user.id,
        username: user.username,
        nickname: user.nickname || user.username,
        role: null,
        avatar: user.avatar,
        alive: true,
        voted: false,
      })
    }
    setPlayers(newPlayers)
  }, [user])

  // 开始游戏
  const startGame = () => {
    addAIPlayers()
    setGameState({ phase: 'night', round: 1, timeLeft: 30, winner: null })
    
    // 分配角色
    const roles: Role[] = ['werewolf', 'werewolf', 'seer', 'witch', 'hunter', 'guard']
    const shuffled = [...roles].sort(() => Math.random() - 0.5)
    
    setPlayers(prev => prev.map((p, i) => ({
      ...p,
      role: shuffled[i] || 'villager' as Role,
    })))
    
    // 设置当前用户角色
    if (user) {
      const myPlayer = players.find(p => p.id === user.id)
      if (myPlayer) {
        setMyRole(shuffled[0])
      }
    }
    
    setChatMessages([{ user: '系统', text: '游戏开始！天黑请闭眼...', type: 'public' }])
    setActionResult('')
  }

  // 夜晚行动
  const handleNightAction = (targetId: number) => {
    if (gameState.phase !== 'night') return
    
    if (myRole === 'werewolf') {
      setNightActions(prev => ({ ...prev, werewolfTarget: targetId }))
      setActionResult(`选择击杀 ${players.find(p => p.id === targetId)?.nickname}`)
    } else if (myRole === 'seer') {
      setNightActions(prev => ({ ...prev, seerTarget: targetId }))
      const target = players.find(p => p.id === targetId)
      if (target) {
        const isWolf = target.role === 'werewolf'
        setActionResult(`查验 ${target.nickname}：${isWolf ? '🐺 狼人' : '👤 好人'}`)
      }
    } else if (myRole === 'witch') {
      setNightActions(prev => ({ ...prev, witchPoison: targetId }))
      setActionResult(`选择毒杀 ${players.find(p => p.id === targetId)?.nickname}`)
    } else if (myRole === 'guard') {
      setNightActions(prev => ({ ...prev, guardTarget: targetId }))
      setActionResult(`选择守护 ${players.find(p => p.id === targetId)?.nickname}`)
    }
  }

  // 白天投票
  const handleVote = (targetId: number) => {
    if (gameState.phase !== 'day' && gameState.phase !== 'voting') return
    if (!players.find(p => p.id === user?.id)?.alive) return
    
    setPlayers(prev => prev.map(p => ({
      ...p,
      voted: p.id === targetId
    })))
    setActionResult(`你已投票给 ${players.find(p => p.id === targetId)?.nickname}`)
  }

  // 结束夜晚/白天
  const endPhase = () => {
    if (gameState.phase === 'night') {
      // 模拟夜晚结果
      let killed = nightActions.werewolfTarget
      if (killed && nightActions.guardTarget === killed) {
        killed = null
        setActionResult('守卫成功守护了目标！')
      } else if (killed && nightActions.witchHeal) {
        killed = null
        setActionResult('女巫使用了解药！')
      }
      
      if (killed) {
        setPlayers(prev => prev.map(p => ({
          ...p,
          alive: p.id !== killed
        })))
        const deadPlayer = players.find(p => p.id === killed)
        setChatMessages(prev => [...prev, {
          user: '系统',
          text: `${deadPlayer?.nickname} 被狼人杀死了！身份：${deadPlayer?.role ? ROLE_INFO[deadPlayer.role].name : '未知'}`,
          type: 'public'
        }])
      }
      
      setGameState(prev => ({ ...prev, phase: 'day', timeLeft: 60 }))
      setNightActions({ seerTarget: null, witchHeal: false, witchPoison: null, guardTarget: null, werewolfTarget: null })
    } else if (gameState.phase === 'day') {
      setGameState(prev => ({ ...prev, phase: 'voting', timeLeft: 30 }))
    } else if (gameState.phase === 'voting') {
      // 统计投票
      const votedPlayer = players.find(p => p.voted)
      if (votedPlayer) {
        setPlayers(prev => prev.map(p => ({
          ...p,
          alive: p.id !== votedPlayer.id,
          voted: false
        })))
        setChatMessages(prev => [...prev, {
          user: '系统',
          text: `${votedPlayer.nickname} 被投票出局！身份：${votedPlayer.role ? ROLE_INFO[votedPlayer.role].name : '未知'}`,
          type: 'public'
        }])
        
        // 检查胜负
        const alivePlayers = players.filter(p => p.alive && p.id !== votedPlayer.id)
        const werewolves = alivePlayers.filter(p => p.role === 'werewolf')
        const villagers = alivePlayers.filter(p => p.role !== 'werewolf')
        
        if (werewolves.length === 0) {
          setGameState(prev => ({ ...prev, phase: 'ended', winner: 'villagers' }))
          setChatMessages(prev => [...prev, { user: '系统', text: '🎉 村民胜利！', type: 'public' }])
          return
        }
        if (werewolves.length >= villagers.length) {
          setGameState(prev => ({ ...prev, phase: 'ended', winner: 'werewolves' }))
          setChatMessages(prev => [...prev, { user: '系统', text: '🐺 狼人胜利！', type: 'public' }])
          return
        }
      }
      
      setGameState(prev => ({ ...prev, phase: 'night', round: prev.round + 1, timeLeft: 30 }))
    }
  }

  // 发送聊天
  const sendChat = () => {
    if (!chatInput.trim()) return
    if (gameState.phase === 'night' && myRole !== 'werewolf') {
      setChatMessages(prev => [...prev, {
        user: user?.nickname || '我',
        text: chatInput,
        type: 'private'
      }])
    } else {
      setChatMessages(prev => [...prev, {
        user: user?.nickname || '我',
        text: chatInput,
        type: 'public'
      }])
    }
    setChatInput('')
  }

  // 计时器
  useEffect(() => {
    if (gameState.timeLeft <= 0 || gameState.phase === 'waiting' || gameState.phase === 'ended') return
    
    const timer = setInterval(() => {
      setGameState(prev => {
        if (prev.timeLeft <= 1) {
          if (prev.phase === 'night') {
            endPhase()
            return { ...prev, timeLeft: 60, phase: 'day' as const }
          } else if (prev.phase === 'day') {
            return { ...prev, timeLeft: 30, phase: 'voting' as const }
          } else if (prev.phase === 'voting') {
            endPhase()
            return { ...prev, timeLeft: 30, phase: 'night' as const, round: prev.round + 1 }
          }
        }
        return { ...prev, timeLeft: prev.timeLeft - 1 }
      })
    }, 1000)
    
    return () => clearInterval(timer)
  }, [gameState.phase, gameState.timeLeft])

  // 渲染角色徽章
  const renderRoleBadge = (role: Role) => {
    const info = ROLE_INFO[role]
    const Icon = info.icon
    return (
      <span
        className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold"
        style={{ backgroundColor: `${info.color}20`, color: info.color }}
      >
        <Icon className="h-3 w-3" />
        {info.name}
      </span>
    )
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <Sidebar />
      
      <main className="ml-16 flex-1 p-6">
        {/* 标题 */}
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold text-white flex items-center justify-center gap-3">
            <Skull className="h-8 w-8 text-red-500" />
            经典狼人杀
          </h1>
          <p className="mt-2 text-gray-400">天黑请闭眼，狼人请睁眼...</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 左侧：游戏区域 */}
          <div className="lg:col-span-2 space-y-6">
            {/* 游戏状态 */}
            <div className="rounded-2xl bg-white/10 backdrop-blur p-4 border border-white/20">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-gradient-to-r from-purple-500 to-pink-500 px-4 py-2 text-sm font-bold text-white">
                    第 {gameState.round} 轮
                  </span>
                  <span className={cn(
                    'rounded-full px-4 py-2 text-sm font-bold',
                    gameState.phase === 'night' && 'bg-gray-800 text-gray-300',
                    gameState.phase === 'day' && 'bg-yellow-500/20 text-yellow-300',
                    gameState.phase === 'voting' && 'bg-red-500/20 text-red-300',
                    gameState.phase === 'waiting' && 'bg-blue-500/20 text-blue-300',
                    gameState.phase === 'ended' && 'bg-green-500/20 text-green-300',
                  )}>
                    {gameState.phase === 'waiting' && '等待开始'}
                    {gameState.phase === 'night' && '🌙 夜晚'}
                    {gameState.phase === 'day' && '☀️ 白天讨论'}
                    {gameState.phase === 'voting' && '🗳️ 投票阶段'}
                    {gameState.phase === 'ended' && (gameState.winner === 'villagers' ? '🎉 村民胜利' : '🐺 狼人胜利')}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-white">
                  <Timer className="h-5 w-5" />
                  <span className={cn(
                    'text-2xl font-bold',
                    gameState.timeLeft <= 10 && 'text-red-400 animate-pulse'
                  )}>
                    {gameState.timeLeft}s
                  </span>
                </div>
              </div>
              
              {/* 操作按钮 */}
              {gameState.phase === 'waiting' && (
                <button
                  onClick={startGame}
                  className="w-full rounded-xl bg-gradient-to-r from-red-500 to-pink-600 py-3 text-lg font-bold text-white shadow-lg hover:shadow-xl transition-all hover:-translate-y-0.5"
                >
                  <Play className="h-5 w-5 inline mr-2" />
                  开始游戏
                </button>
              )}
              
              {gameState.phase === 'night' && myRole && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-gray-800/50 p-4">
                    <p className="text-gray-400 text-sm">你的身份：</p>
                    <div className="flex items-center gap-3 mt-2">
                      {renderRoleBadge(myRole)}
                      <span className="text-white">{ROLE_INFO[myRole].description}</span>
                    </div>
                  </div>
                  
                  <button
                    onClick={endPhase}
                    className="w-full rounded-xl bg-gradient-to-r from-gray-700 to-gray-800 py-3 text-lg font-bold text-white shadow-lg hover:shadow-xl transition-all"
                  >
                    结束夜晚行动
                  </button>
                </div>
              )}
              
              {gameState.phase === 'day' && (
                <button
                  onClick={endPhase}
                  className="w-full rounded-xl bg-gradient-to-r from-yellow-500 to-orange-600 py-3 text-lg font-bold text-white shadow-lg hover:shadow-xl transition-all"
                >
                  进入投票阶段
                </button>
              )}
              
              {gameState.phase === 'voting' && (
                <button
                  onClick={endPhase}
                  className="w-full rounded-xl bg-gradient-to-r from-red-500 to-pink-600 py-3 text-lg font-bold text-white shadow-lg hover:shadow-xl transition-all"
                >
                  公布投票结果
                </button>
              )}
              
              {gameState.phase === 'ended' && (
                <button
                  onClick={() => {
                    setGameState({ phase: 'waiting', round: 1, timeLeft: 0, winner: null })
                    setPlayers([])
                    setMyRole(null)
                    setChatMessages([])
                    setActionResult('')
                  }}
                  className="w-full rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 py-3 text-lg font-bold text-white shadow-lg hover:shadow-xl transition-all"
                >
                  <RotateCcw className="h-5 w-5 inline mr-2" />
                  再来一局
                </button>
              )}
            </div>

            {/* 玩家列表 */}
            <div className="rounded-2xl bg-white/10 backdrop-blur p-4 border border-white/20">
              <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                <Users className="h-5 w-5" />
                玩家列表 ({players.filter(p => p.alive).length} 存活)
              </h3>
              
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {players.map((player) => (
                  <div
                    key={player.id}
                    onClick={() => {
                      if (gameState.phase === 'night' || gameState.phase === 'voting') {
                        setSelectedPlayer(player.id)
                        if (gameState.phase === 'night') {
                          handleNightAction(player.id)
                        } else if (gameState.phase === 'voting') {
                          handleVote(player.id)
                        }
                      }
                    }}
                    className={cn(
                      'relative rounded-xl p-3 transition-all cursor-pointer',
                      player.alive
                        ? 'bg-gray-800/50 hover:bg-gray-700/50 hover:scale-105'
                        : 'bg-gray-900/50 opacity-50',
                      selectedPlayer === player.id && 'ring-2 ring-purple-500',
                      player.voted && 'ring-2 ring-red-500',
                      (gameState.phase === 'night' || gameState.phase === 'voting') && 'hover:ring-2 hover:ring-purple-400'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-gradient-to-br from-gray-600 to-gray-800 flex items-center justify-center text-white font-bold">
                        {player.avatar ? (
                          <img src={player.avatar} alt="" className="h-full w-full rounded-full object-cover" />
                        ) : (
                          player.nickname.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white font-medium truncate">{player.nickname}</p>
                        <p className="text-xs text-gray-400">@{player.username}</p>
                      </div>
                    </div>
                    
                    {/* 死亡标记 */}
                    {!player.alive && (
                      <div className="absolute top-2 right-2">
                        <Skull className="h-4 w-4 text-red-500" />
                      </div>
                    )}
                    
                    {/* 投票标记 */}
                    {player.voted && gameState.phase === 'voting' && (
                      <div className="absolute top-2 right-2">
                        <CheckCircle className="h-4 w-4 text-red-500" />
                      </div>
                    )}
                    
                    {/* 角色显示（死亡后显示） */}
                    {!player.alive && player.role && (
                      <div className="mt-2">
                        {renderRoleBadge(player.role)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              
              {players.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p>点击开始游戏进入对局</p>
                </div>
              )}
            </div>

            {/* 行动结果 */}
            {actionResult && (
              <div className="rounded-2xl bg-gradient-to-r from-purple-500/20 to-pink-500/20 p-4 border border-purple-500/30">
                <p className="text-purple-200 font-medium">{actionResult}</p>
              </div>
            )}
          </div>

          {/* 右侧：聊天和信息 */}
          <div className="space-y-6">
            {/* 聊天框 */}
            <div className="rounded-2xl bg-white/10 backdrop-blur p-4 border border-white/20 h-[400px] flex flex-col">
              <h3 className="text-white font-bold mb-3 flex items-center gap-2">
                <MessageCircle className="h-5 w-5" />
                聊天
              </h3>
              
              <div className="flex-1 overflow-y-auto space-y-2 mb-3">
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      'rounded-xl p-3 text-sm',
                      msg.user === '系统' ? 'bg-blue-500/20 text-blue-200' :
                      msg.type === 'private' ? 'bg-gray-700/50 text-gray-300 italic' :
                      'bg-gray-800/50 text-gray-200'
                    )}
                  >
                    <span className="font-bold mr-2">{msg.user}:</span>
                    {msg.text}
                  </div>
                ))}
                
                {chatMessages.length === 0 && (
                  <div className="text-center py-8 text-gray-500">
                    <MessageCircle className="h-8 w-8 mx-auto mb-2 opacity-30" />
                    <p>游戏开始后可以聊天</p>
                  </div>
                )}
              </div>
              
              {gameState.phase !== 'waiting' && gameState.phase !== 'ended' && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && sendChat()}
                    placeholder="输入消息..."
                    className="flex-1 rounded-xl bg-gray-800 border border-gray-700 px-4 py-2 text-white text-sm outline-none focus:border-purple-500"
                  />
                  <button
                    onClick={sendChat}
                    className="rounded-xl bg-purple-600 px-4 py-2 text-white hover:bg-purple-700 transition-colors"
                  >
                    发送
                  </button>
                </div>
              )}
            </div>

            {/* 角色说明 */}
            <div className="rounded-2xl bg-white/10 backdrop-blur p-4 border border-white/20">
              <button
                onClick={() => setShowRoleInfo(!showRoleInfo)}
                className="w-full flex items-center justify-between text-white font-bold"
              >
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5" />
                  角色说明
                </span>
                <span className="text-sm text-gray-400">{showRoleInfo ? '收起' : '展开'}</span>
              </button>
              
              {showRoleInfo && (
                <div className="mt-4 space-y-3">
                  {Object.entries(ROLE_INFO).map(([key, info]) => {
                    const Icon = info.icon
                    return (
                      <div
                        key={key}
                        className="rounded-xl bg-gray-800/50 p-3"
                        style={{ borderLeft: `3px solid ${info.color}` }}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <Icon className="h-4 w-4" style={{ color: info.color }} />
                          <span className="text-white font-medium">{info.name}</span>
                        </div>
                        <p className="text-xs text-gray-400">{info.description}</p>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* 游戏规则 */}
            <div className="rounded-2xl bg-white/10 backdrop-blur p-4 border border-white/20">
              <h3 className="text-white font-bold mb-3 flex items-center gap-2">
                <Trophy className="h-5 w-5" />
                游戏规则
              </h3>
              <ul className="space-y-2">
                {GAME_RULES.map((rule, idx) => (
                  <li key={idx} className="text-sm text-gray-300">{rule}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
