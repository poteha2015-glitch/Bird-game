export function connect(player, onMessage) {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(protocol + '//' + location.host + '/play')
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
