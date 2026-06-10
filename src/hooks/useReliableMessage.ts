import { useState, useCallback, useRef, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { chatWS } from '@/services/websocket';
import { useRoomStore } from '@/store/roomStore';
import type { PendingMessage } from '@/types';

const MAX_RETRY = 3;
const RETRY_DELAY = 5000;
const PENDING_TIMEOUT = 8000;

export function useReliableMessage(currentRoomId: number | null) {
  const [pendingMessages, setPendingMessages] = useState<Map<string, PendingMessage>>(new Map());
  const retryTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const timeoutTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const { addMessage } = useRoomStore();

  const removePendingMessage = useCallback((messageId: string) => {
    setPendingMessages((prev) => {
      const newMap = new Map(prev);
      newMap.delete(messageId);
      return newMap;
    });
    const retryTimer = retryTimers.current.get(messageId);
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimers.current.delete(messageId);
    }
    const timeoutTimer = timeoutTimers.current.get(messageId);
    if (timeoutTimer) {
      clearTimeout(timeoutTimer);
      timeoutTimers.current.delete(messageId);
    }
  }, []);

  const handleAck = useCallback((messageId: string, success: boolean) => {
    // 收到 ack 后，立即从 pending 中移除，无论成功失败
    removePendingMessage(messageId);
  }, [removePendingMessage]);

  useEffect(() => {
    const handleMessageAck = (msg: {
      type: string;
      message_id?: string;
      success?: boolean;
    }) => {
      if (msg.type === 'message_ack' && msg.message_id) {
        handleAck(msg.message_id, msg.success === true);
      }
    };
    chatWS.on('message_ack', handleMessageAck);
    return () => {
      chatWS.off('message_ack', handleMessageAck);
    };
  }, [handleAck]);

  const sendMessage = useCallback((content: string, reply_to?: string) => {
    if (!currentRoomId) return;
    const messageId = uuidv4();
    const pending: PendingMessage = {
      message_id: messageId,
      room_id: currentRoomId,
      content,
      status: 'sending',
      retryCount: 0,
      createdAt: Date.now(),
    };
    setPendingMessages((prev) => new Map(prev).set(messageId, pending));

    const send = () => {
      chatWS.send({
        type: 'chat_message',
        message_id: messageId,
        room_id: currentRoomId,
        content,
        reply_to,
      });
    };

    const scheduleRetry = () => {
      setPendingMessages((prev) => {
        const newMap = new Map(prev);
        const pending = newMap.get(messageId);
        if (pending && pending.status === 'sending' && pending.retryCount < MAX_RETRY) {
          pending.retryCount += 1;
          const timer = setTimeout(() => {
            send();
            if (pending.retryCount < MAX_RETRY) {
              scheduleRetry();
            }
          }, RETRY_DELAY);
          retryTimers.current.set(messageId, timer);
        }
        return newMap;
      });
    };

    send();
    scheduleRetry();

    // 超时后自动从 pending 中移除
    const timeoutTimer = setTimeout(() => {
      removePendingMessage(messageId);
    }, PENDING_TIMEOUT);
    timeoutTimers.current.set(messageId, timeoutTimer);

    return messageId;
  }, [currentRoomId, removePendingMessage]);

  const updateMessageStatus = useCallback((messageId: string, status: PendingMessage['status']) => {
    setPendingMessages((prev) => {
      const newMap = new Map(prev);
      const pending = newMap.get(messageId);
      if (pending) {
        pending.status = status;
      }
      return newMap;
    });
  }, []);

  useEffect(() => {
    return () => {
      retryTimers.current.forEach((timer) => clearTimeout(timer));
      retryTimers.current.clear();
      timeoutTimers.current.forEach((timer) => clearTimeout(timer));
      timeoutTimers.current.clear();
    };
  }, []);

  return {
    sendMessage,
    pendingMessages,
    updateMessageStatus,
    removePendingMessage,
  };
}

