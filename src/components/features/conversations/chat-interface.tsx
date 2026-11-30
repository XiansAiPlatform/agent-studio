'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Conversation, Topic, Message } from '@/types/conversation';
import { ChatHeader } from './chat-header';
import { ChatInputArea } from './chat-input-area';
import { MessagesArea } from './messages-area';
import { useChatScroll } from './hooks/use-chat-scroll';
import { useDocumentScrollLock } from '@/hooks/use-document-scroll-lock';
import type { FileUploadPayload } from './types';

interface ChatInterfaceProps {
  conversation: Conversation;
  selectedTopicId: string;
  onSendMessage?: (content: string, topicId: string, files?: FileUploadPayload[]) => void;
  /** Whether file attachments are supported for this conversation. */
  allowFileUpload?: boolean;
  isLoadingMessages?: boolean;
  onLoadMoreMessages?: () => void;
  isLoadingMoreMessages?: boolean;
  hasMoreMessages?: boolean;
  activationName?: string;
  hideHeader?: boolean;
  isActivationActive?: boolean;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  /** Agent info from deployment - shown in empty state when no messages */
  agentInfo?: { summary: string | null; description: string | null; category: string | null; samplePrompts: string[] | null } | null;
  /** After rating an agent message */
  onMessageFeedbackSubmitted?: (
    messageId: string,
    feedback: NonNullable<Message['feedback']>
  ) => void;
  /** Hide input and feedback when admin is viewing another user's thread. */
  readOnly?: boolean;
  /** Hide feedback only, for visitors who are not tenant members. */
  disableFeedback?: boolean;
}

function useSamplePromptClick(
  setMessageInput: (v: string) => void,
  inputRef?: React.RefObject<HTMLTextAreaElement | null>
) {
  return useCallback(
    (prompt: string) => {
      setMessageInput(prompt);
      inputRef?.current?.focus?.();
    },
    [setMessageInput, inputRef]
  );
}

export function ChatInterface({
  conversation,
  selectedTopicId,
  onSendMessage,
  allowFileUpload = false,
  isLoadingMessages = false,
  onLoadMoreMessages,
  isLoadingMoreMessages = false,
  hasMoreMessages = false,
  activationName,
  hideHeader = false,
  isActivationActive = true,
  inputRef: externalInputRef,
  agentInfo,
  onMessageFeedbackSubmitted,
  readOnly = false,
  disableFeedback = false,
}: ChatInterfaceProps) {
  const [messageInput, setMessageInput] = useState('');
  const onSamplePromptClick = useSamplePromptClick(setMessageInput, externalInputRef);
  const [isTyping, setIsTyping] = useState(false);
  const lastAgentMessageIdRef = useRef<string | null>(null);
  const lastProgressMessageIdRef = useRef<string | null>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const selectedTopic = conversation.topics.find(t => t.id === selectedTopicId);

  const scheduleTypingEnd = useCallback(() => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => setIsTyping(false), 2 * 60 * 1000);
  }, []);

  useEffect(() => () => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  }, []);

  const { messagesEndRef, messagesContainerRef } = useChatScroll({
    messages: selectedTopic?.messages ?? [],
    hasMoreMessages,
    isLoadingMoreMessages,
    onLoadMoreMessages,
    selectedTopicId,
    isTyping,
  });

  useDocumentScrollLock();

  // Clear typing indicator only when agent *chat* response arrives (not reasoning/tool steps)
  useEffect(() => {
    if (!selectedTopic || !isTyping) return;

    const agentChatMessages = selectedTopic.messages.filter(
      m => m.role === 'agent' && (m.messageType?.toLowerCase() !== 'reasoning' && m.messageType?.toLowerCase() !== 'tool')
    );
    const lastChatMessage = agentChatMessages[agentChatMessages.length - 1];

    if (lastChatMessage && lastChatMessage.id !== lastAgentMessageIdRef.current) {
      lastAgentMessageIdRef.current = lastChatMessage.id;
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
      setIsTyping(false);
    }
  }, [selectedTopic?.messages, isTyping]);

  // Reset typing timeout when a new progress message arrives
  useEffect(() => {
    if (!selectedTopic || !isTyping) return;

    const progressMessages = selectedTopic.messages.filter(
      m => m.role === 'agent' && (m.messageType?.toLowerCase() === 'reasoning' || m.messageType?.toLowerCase() === 'tool')
    );
    const lastProgress = progressMessages[progressMessages.length - 1];
    if (!lastProgress) return;
    if (lastProgress.id === lastProgressMessageIdRef.current) return;

    lastProgressMessageIdRef.current = lastProgress.id;
    scheduleTypingEnd();
  }, [selectedTopic?.messages, isTyping, scheduleTypingEnd]);

  const handleSendMessage = (files?: FileUploadPayload[]) => {
    const hasText = messageInput.trim().length > 0;
    const hasFiles = !!files && files.length > 0;
    if ((!hasText && !hasFiles) || !selectedTopicId || !isActivationActive) return;

    const currentTopic = conversation.topics.find(t => t.id === selectedTopicId);
    if (currentTopic) {
      const agentChatMessages = currentTopic.messages.filter(
        m => m.role === 'agent' && (m.messageType?.toLowerCase() !== 'reasoning' && m.messageType?.toLowerCase() !== 'tool')
      );
      lastAgentMessageIdRef.current = agentChatMessages[agentChatMessages.length - 1]?.id ?? null;
    }

    onSendMessage?.(messageInput, selectedTopicId, files);
    setMessageInput('');
    lastProgressMessageIdRef.current = null;
    setIsTyping(true);
    scheduleTypingEnd();
  };

  if (!selectedTopic) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        No topic selected
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-w-0 bg-card overflow-hidden">
      {!hideHeader && (
        <ChatHeader
          conversation={conversation}
          selectedTopic={selectedTopic}
          activationName={activationName}
        />
      )}

      <MessagesArea
        messages={selectedTopic.messages}
        activationName={activationName}
        agentName={conversation.agent.name}
        topicName={selectedTopic.name}
        isLoadingMessages={isLoadingMessages}
        isLoadingMoreMessages={isLoadingMoreMessages}
        hasMoreMessages={hasMoreMessages}
        isTyping={isTyping}
        onLoadMoreMessages={onLoadMoreMessages}
        messagesContainerRef={messagesContainerRef}
        messagesEndRef={messagesEndRef}
        agentInfo={agentInfo}
        onSamplePromptClick={onSamplePromptClick}
        onMessageFeedbackSubmitted={readOnly || disableFeedback ? undefined : onMessageFeedbackSubmitted}
        disableFeedback={readOnly || disableFeedback}
      />

      {readOnly ? (
        <div className="shrink-0 border-t border-border/60 bg-muted/40 px-4 py-3 text-center text-sm text-muted-foreground">
          Read-only: you are viewing another user&apos;s conversation.
        </div>
      ) : (
        <ChatInputArea
          messageInput={messageInput}
          onMessageChange={setMessageInput}
          onSendMessage={handleSendMessage}
          allowFileUpload={allowFileUpload}
          selectedTopicId={selectedTopicId}
          activationName={activationName || 'Agent'}
          isActivationActive={isActivationActive}
          inputRef={externalInputRef}
        />
      )}
    </div>
  );
}
