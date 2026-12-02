package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"log"
	"net/http"
	"net/url"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// ============================================================================
// WebSocket Hub — Connection management & broadcast for multiplayer
// ============================================================================

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		origin := r.Header.Get("Origin")
		if origin == "" {
			return true
		}
		u, err := url.Parse(origin)
		if err != nil {
			return false
		}
		host := u.Hostname()
		return host == "localhost" || host == "127.0.0.1" || host == "::1" || u.Host == r.Host
	},
}

// MessageType constants for WebSocket messages
const (
	MsgTypeChat        = "chat"
	MsgTypeGameState   = "game_state"
	MsgTypeQuizStart   = "quiz_start"
	MsgTypeQuizAnswer  = "quiz_answer"
	MsgTypeQuizResult  = "quiz_result"
	MsgTypeRoomJoin    = "room_join"
	MsgTypeRoomLeave   = "room_leave"
	MsgTypeRoomUpdate  = "room_update"
	MsgTypePlayerReady = "player_ready"
	MsgTypeBattleStart = "battle_start"
	MsgTypeBattleEnd   = "battle_end"
	MsgTypeHeartbeat   = "heartbeat"
	MsgTypeError       = "error"
	MsgTypeSystem      = "system"
)

// WSMessage is the standard WebSocket message envelope
type WSMessage struct {
	Type      string          `json:"type"`
	Room      string          `json:"room,omitempty"`
	From      string          `json:"from,omitempty"`
	To        string          `json:"to,omitempty"`
	Data      json.RawMessage `json:"data,omitempty"`
	Timestamp int64           `json:"timestamp"`
}

// Client represents a single WebSocket connection
type Client struct {
	ID       string
	Name     string
	Room     string
	Conn     *websocket.Conn
	Send     chan []byte
	Hub      *Hub
	mu       sync.Mutex
	IsAlive  bool
	JoinedAt time.Time
}

// Room holds clients in a multiplayer game room
type Room struct {
	Code       string
	Clients    map[string]*Client
	MaxPlayers int
	Status     string // "waiting", "playing", "finished"
	CreatedAt  time.Time
	mu         sync.RWMutex
}

// Hub maintains the set of active clients and rooms
type Hub struct {
	Clients    map[string]*Client
	Rooms      map[string]*Room
	Register   chan *Client
	Unregister chan *Client
	Broadcast  chan []byte
	mu         sync.RWMutex
}

// NewHub creates a new Hub instance
func NewHub() *Hub {
	return &Hub{
		Clients:    make(map[string]*Client),
		Rooms:      make(map[string]*Room),
		Register:   make(chan *Client),
		Unregister: make(chan *Client),
		Broadcast:  make(chan []byte, 256),
	}
}

// Run starts the hub's main loop
func (h *Hub) Run() {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case client := <-h.Register:
			h.mu.Lock()
			h.Clients[client.ID] = client
			h.mu.Unlock()
			log.Printf("[WS Hub] Client registered: %s (%s)", client.ID, client.Name)

			// Send welcome message
			welcome := WSMessage{
				Type:      MsgTypeSystem,
				Data:      mustMarshal(map[string]string{"message": "Welcome to Schatetsu!"}),
				Timestamp: time.Now().UnixMilli(),
			}
			if data, err := json.Marshal(welcome); err == nil {
				client.Send <- data
			}

			// Broadcast updated player count
			h.broadcastPlayerCount()

		case client := <-h.Unregister:
			h.mu.Lock()
			if _, ok := h.Clients[client.ID]; ok {
				delete(h.Clients, client.ID)
				close(client.Send)
				log.Printf("[WS Hub] Client unregistered: %s (%s)", client.ID, client.Name)
			}
			h.mu.Unlock()

			// Remove from room if in one
			if client.Room != "" {
				h.leaveRoom(client)
			}

			h.broadcastPlayerCount()

		case message := <-h.Broadcast:
			var stale []*Client
			h.mu.RLock()
			for _, client := range h.Clients {
				select {
				case client.Send <- message:
				default:
					stale = append(stale, client)
				}
			}
			h.mu.RUnlock()
			if len(stale) > 0 {
				h.mu.Lock()
				for _, client := range stale {
					if _, exists := h.Clients[client.ID]; exists {
						delete(h.Clients, client.ID)
						close(client.Send)
					}
				}
				h.mu.Unlock()
			}

		case <-ticker.C:
			h.pingClients()
			h.cleanupStaleRooms()
		}
	}
}

// broadcastPlayerCount sends the current online player count to all clients
func (h *Hub) broadcastPlayerCount() {
	h.mu.RLock()
	count := len(h.Clients)
	h.mu.RUnlock()

	msg := WSMessage{
		Type:      MsgTypeSystem,
		Data:      mustMarshal(map[string]int{"online_count": count}),
		Timestamp: time.Now().UnixMilli(),
	}
	if data, err := json.Marshal(msg); err == nil {
		h.Broadcast <- data
	}
}

// pingClients checks all clients are still alive
func (h *Hub) pingClients() {
	heartbeat := WSMessage{
		Type:      MsgTypeHeartbeat,
		Timestamp: time.Now().UnixMilli(),
	}
	data, err := json.Marshal(heartbeat)
	if err != nil {
		return
	}

	var expired []*Client
	h.mu.RLock()
	for _, client := range h.Clients {
		client.mu.Lock()
		if client.IsAlive {
			client.IsAlive = false
			select {
			case client.Send <- data:
			default:
			}
		} else {
			expired = append(expired, client)
		}
		client.mu.Unlock()
	}
	h.mu.RUnlock()

	for _, c := range expired {
		select {
		case h.Unregister <- c:
		default:
		}
	}
}

// cleanupStaleRooms removes empty or finished rooms older than 10 minutes
func (h *Hub) cleanupStaleRooms() {
	h.mu.Lock()
	defer h.mu.Unlock()

	cutoff := time.Now().Add(-10 * time.Minute)
	for code, room := range h.Rooms {
		room.mu.RLock()
		empty := len(room.Clients) == 0
		stale := room.CreatedAt.Before(cutoff) && room.Status == "finished"
		room.mu.RUnlock()

		if empty || stale {
			delete(h.Rooms, code)
			log.Printf("[WS Hub] Room cleaned up: %s", code)
		}
	}
}

// createRoom creates a new multiplayer room
func (h *Hub) createRoom(code string, maxPlayers int) *Room {
	h.mu.Lock()
	defer h.mu.Unlock()

	room := &Room{
		Code:       code,
		Clients:    make(map[string]*Client),
		MaxPlayers: maxPlayers,
		Status:     "waiting",
		CreatedAt:  time.Now(),
	}
	h.Rooms[code] = room
	log.Printf("[WS Hub] Room created: %s (max %d)", code, maxPlayers)
	return room
}

// joinRoom adds a client to a room
func (h *Hub) joinRoom(client *Client, code string) error {
	h.mu.RLock()
	room, exists := h.Rooms[code]
	h.mu.RUnlock()

	if !exists {
		room = h.createRoom(code, 2)
	}

	room.mu.Lock()
	defer room.mu.Unlock()

	if len(room.Clients) >= room.MaxPlayers {
		return &RoomFullError{Code: code}
	}

	room.Clients[client.ID] = client
	client.Room = code

	// Notify room members
	joinMsg := WSMessage{
		Type: MsgTypeRoomJoin,
		Room: code,
		From: client.Name,
		Data: mustMarshal(map[string]interface{}{
			"player":       client.Name,
			"player_count": len(room.Clients),
			"max_players":  room.MaxPlayers,
		}),
		Timestamp: time.Now().UnixMilli(),
	}
	h.broadcastToRoom(room, joinMsg)

	return nil
}

// leaveRoom removes a client from their room
func (h *Hub) leaveRoom(client *Client) {
	h.mu.RLock()
	room, exists := h.Rooms[client.Room]
	h.mu.RUnlock()

	if !exists {
		return
	}

	room.mu.Lock()
	delete(room.Clients, client.ID)
	remaining := len(room.Clients)
	room.mu.Unlock()

	leaveMsg := WSMessage{
		Type: MsgTypeRoomLeave,
		Room: client.Room,
		From: client.Name,
		Data: mustMarshal(map[string]interface{}{
			"player":       client.Name,
			"player_count": remaining,
		}),
		Timestamp: time.Now().UnixMilli(),
	}
	h.broadcastToRoom(room, leaveMsg)

	client.Room = ""
}

// broadcastToRoom sends a message to all clients in a room
func (h *Hub) broadcastToRoom(room *Room, msg WSMessage) {
	data, err := json.Marshal(msg)
	if err != nil {
		return
	}

	room.mu.RLock()
	defer room.mu.RUnlock()

	for _, client := range room.Clients {
		select {
		case client.Send <- data:
		default:
		}
	}
}

// GetRoomInfo returns info about a specific room
func (h *Hub) GetRoomInfo(code string) map[string]interface{} {
	h.mu.RLock()
	room, exists := h.Rooms[code]
	h.mu.RUnlock()

	if !exists {
		return nil
	}

	room.mu.RLock()
	defer room.mu.RUnlock()

	players := make([]string, 0, len(room.Clients))
	for _, c := range room.Clients {
		players = append(players, c.Name)
	}

	return map[string]interface{}{
		"code":        room.Code,
		"status":      room.Status,
		"players":     players,
		"max_players": room.MaxPlayers,
		"created_at":  room.CreatedAt.Format(time.RFC3339),
	}
}

// ListRooms returns info about all active rooms
func (h *Hub) ListRooms() []map[string]interface{} {
	h.mu.RLock()
	defer h.mu.RUnlock()

	rooms := make([]map[string]interface{}, 0, len(h.Rooms))
	for code := range h.Rooms {
		if info := h.GetRoomInfo(code); info != nil {
			rooms = append(rooms, info)
		}
	}
	return rooms
}

// ClientCount returns the number of connected clients
func (h *Hub) ClientCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.Clients)
}

// HandleWebSocket handles incoming WebSocket connections
func (h *Hub) HandleWebSocket(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("[WS Hub] Upgrade error: %v", err)
		return
	}

	playerName := r.URL.Query().Get("name")
	if playerName == "" {
		playerName = "Anonymous"
	}

	client := &Client{
		ID:       generateClientID(),
		Name:     playerName,
		Conn:     conn,
		Send:     make(chan []byte, 256),
		Hub:      h,
		IsAlive:  true,
		JoinedAt: time.Now(),
	}

	h.Register <- client

	go client.writePump()
	go client.readPump()
}

// readPump pumps messages from the WebSocket connection to the hub
func (c *Client) readPump() {
	defer func() {
		c.Hub.Unregister <- c
		c.Conn.Close()
	}()

	c.Conn.SetReadLimit(4096)
	c.Conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.Conn.SetPongHandler(func(string) error {
		c.mu.Lock()
		c.IsAlive = true
		c.mu.Unlock()
		c.Conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})

	for {
		_, message, err := c.Conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseNormalClosure) {
				log.Printf("[WS Hub] Read error for %s: %v", c.ID, err)
			}
			break
		}

		var msg WSMessage
		if err := json.Unmarshal(message, &msg); err != nil {
			log.Printf("[WS Hub] Invalid message from %s: %v", c.ID, err)
			continue
		}

		msg.From = c.Name
		msg.Timestamp = time.Now().UnixMilli()

		c.handleMessage(msg)
	}
}

// writePump pumps messages from the hub to the WebSocket connection
func (c *Client) writePump() {
	ticker := time.NewTicker(25 * time.Second)
	defer func() {
		ticker.Stop()
		c.Conn.Close()
	}()

	for {
		select {
		case message, ok := <-c.Send:
			c.Conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if !ok {
				c.Conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}

			w, err := c.Conn.NextWriter(websocket.TextMessage)
			if err != nil {
				return
			}
			w.Write(message)

			// Drain queued messages
			n := len(c.Send)
			for i := 0; i < n; i++ {
				w.Write([]byte("\n"))
				w.Write(<-c.Send)
			}

			if err := w.Close(); err != nil {
				return
			}

		case <-ticker.C:
			c.Conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := c.Conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

// handleMessage processes an incoming WebSocket message
func (c *Client) handleMessage(msg WSMessage) {
	switch msg.Type {
	case MsgTypeChat:
		if c.Room != "" {
			c.Hub.mu.RLock()
			room := c.Hub.Rooms[c.Room]
			c.Hub.mu.RUnlock()
			if room != nil {
				c.Hub.broadcastToRoom(room, msg)
			}
		}

	case MsgTypeRoomJoin:
		var data struct {
			Room string `json:"room"`
		}
		if err := json.Unmarshal(msg.Data, &data); err == nil && data.Room != "" {
			if err := c.Hub.joinRoom(c, data.Room); err != nil {
				errMsg := WSMessage{
					Type:      MsgTypeError,
					Data:      mustMarshal(map[string]string{"error": err.Error()}),
					Timestamp: time.Now().UnixMilli(),
				}
				if d, e := json.Marshal(errMsg); e == nil {
					c.Send <- d
				}
			}
		}

	case MsgTypeRoomLeave:
		if c.Room != "" {
			c.Hub.leaveRoom(c)
		}

	case MsgTypeQuizAnswer:
		if c.Room != "" {
			c.Hub.mu.RLock()
			room := c.Hub.Rooms[c.Room]
			c.Hub.mu.RUnlock()
			if room != nil {
				c.Hub.broadcastToRoom(room, msg)
			}
		}

	case MsgTypePlayerReady:
		if c.Room != "" {
			c.Hub.mu.RLock()
			room := c.Hub.Rooms[c.Room]
			c.Hub.mu.RUnlock()
			if room != nil {
				c.Hub.broadcastToRoom(room, msg)
			}
		}

	case MsgTypeHeartbeat:
		c.mu.Lock()
		c.IsAlive = true
		c.mu.Unlock()

	default:
		log.Printf("[WS Hub] Unknown message type from %s: %s", c.ID, msg.Type)
	}
}

// RoomFullError is returned when a room is at capacity
type RoomFullError struct {
	Code string
}

func (e *RoomFullError) Error() string {
	return "room " + e.Code + " is full"
}

// Helper functions

func mustMarshal(v interface{}) json.RawMessage {
	data, err := json.Marshal(v)
	if err != nil {
		return json.RawMessage(`{}`)
	}
	return data
}

func generateClientID() string {
	return time.Now().Format("20060102150405") + "-" + randomString(8)
}

func randomString(n int) string {
	b := make([]byte, (n+1)/2)
	if _, err := rand.Read(b); err != nil {
		return "00000000"[:n]
	}
	return hex.EncodeToString(b)[:n]
}
