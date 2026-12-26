// A packaged client has a local origin. It can only join a shared, secure
// game server, never load a remote page or send saved progress to that page.
export function roomEndpoint(address) {
  try {
    const url = new URL(address)
    if (
      !['https:', 'wss:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !['/', '/play'].includes(url.pathname)
    )
      return null
    return 'wss://' + url.host + '/play'
  } catch {
    return null
  }
}

export function connect(player, onMessage, endpoint) {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(endpoint || protocol + '//' + location.host + '/play')
  let closed = false
  const timeout = setTimeout(() => fail('Сервер не ответил. Проверь подключение.'), 8000)
  function fail(reason) {
    if (closed) return
    connection.close()
    onMessage({ type: 'error', reason })
  }
  const connection = {
    send(data) {
      if (socket.readyState === 1) socket.send(JSON.stringify(data))
    },
    close() {
      closed = true
      clearTimeout(timeout)
      socket.close()
    },
    update: null,
  }
  socket.onopen = () => connection.send({ type: 'join', ...player })
  socket.onmessage = (e) => {
    if (closed) return
    clearTimeout(timeout)
    const msg = JSON.parse(e.data)
    if (msg.type === 'error') fail(msg.reason)
    else if (msg.units) connection.update?.(msg)
    else onMessage(msg)
  }
  socket.onclose = () => fail('Нет связи с игровым сервером. Для сетевой игры нужен сервер Bird Game.')
  return connection
}
