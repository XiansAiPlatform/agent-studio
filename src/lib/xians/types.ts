/**
 * Xians Server API Types
 * 
 * Type definitions for Xians server API requests and responses
 */

// Tenant types

/**
 * Tenant details from Xians API
 * Only enabled tenants are returned by the API
 */
export interface XiansTenant {
  tenantId: string
  name: string
  theme?: string
  logo?: {
    url?: string | null
    imgBase64?: string | null
    width?: number
    height?: number
  }
}

/**
 * Tenant from the admin list endpoint
 * GET /api/v1/admin/tenants
 * Returns every tenant on the platform (system-admin scope). Unlike
 * {@link XiansTenant} this includes the `enabled` flag and admin metadata.
 */
export interface XiansAdminTenant {
  id: string
  tenantId: string
  name: string
  domain?: string | null
  description?: string | null
  theme?: string | null
  timezone?: string | null
  enabled: boolean
  createdAt?: string
  createdBy?: string
  updatedAt?: string | null
}

/**
 * Response shape of the paginated GET /api/v1/admin/tenants endpoint.
 */
export interface XiansAdminTenantsPage {
  tenants: XiansAdminTenant[]
  pagination: {
    page: number
    pageSize: number
    totalPages: number
    totalItems: number
    hasNext: boolean
    hasPrevious: boolean
  }
}

/**
 * Participant role from Xians API - used for layout/access; never exposed to client.
 * TenantAdmin and TenantUser are non-participant admin roles that may also appear here.
 */
export type XiansParticipantRole =
  | 'TenantParticipant'
  | 'TenantParticipantAdmin'
  | 'TenantAdmin'
  | 'TenantUser'

/**
 * Participant tenant from the participant API
 * GET /api/v1/admin/participants/{email}/tenants
 * Returns minimal tenant info for tenants user has access to
 */
export interface XiansParticipantTenant {
  tenantId: string
  tenantName: string
  role?: XiansParticipantRole
  /** Whether this participation has been approved by a tenant admin */
  isApproved?: boolean
  theme?: string
  logo?: {
    url?: string | null
    imgBase64?: string | null
    width?: number
    height?: number
  }
}

/**
 * Response from GET /api/v1/admin/participants/{email}/tenants
 * Includes system admin flag and list of tenants
 */
export interface XiansParticipantTenantsResponse {
  isSystemAdmin: boolean
  tenants: XiansParticipantTenant[]
}

// Agent types
export interface XiansAgent {
  id: string
  tenantId: string
  name: string
  description?: string
  type: string
  status: 'active' | 'inactive'
  config: Record<string, any>
  createdAt: string
  updatedAt: string
}

export interface CreateAgentRequest {
  name: string
  description?: string
  type: string
  config?: Record<string, any>
}

// Agent Template types
export interface XiansAgentTemplateAgent {
  id: string
  name: string
  tenant: string | null
  createdBy: string
  createdAt: string
  ownerAccess: string[]
  readAccess: string[]
  writeAccess: string[]
  systemScoped: boolean
  onboardingJson: any | null
  description: string | null
  summary: string | null
  version: string | null
  author: string | null
  category?: string | null
}

export interface XiansAgentTemplateDefinition {
  id: string
  workflowType: string
  agent: string
  name: string | null
  hash: string
  source: string
  markdown: string
  activityDefinitions: any[]
  parameterDefinitions: Array<{
    name: string
    type: string
    description?: string
    optional?: boolean
  }>
  createdAt: string
  updatedAt: string
  createdBy: string
  tenant: string | null
  systemScoped: boolean
  activable?: boolean
  /** Chat-eligible built-in / supervisor workflow. New workflows set this true. */
  isBuiltIn?: boolean
  summary?: string | null
  onboardingJson?: any | null
}

export interface XiansAgentTemplate {
  agent: XiansAgentTemplateAgent
  definitions: XiansAgentTemplateDefinition[]
}

// Agent Deployment types
export interface XiansAgentDeployment {
  id: string
  tenant: string
  createdBy: string
  createdAt: string
  ownerAccess: string[]
  readAccess: string[]
  writeAccess: string[]
  systemScoped: boolean
  onboardingJson: any | null
  name: string
  description: string | null
  summary: string | null
  version: string | null
  author: string | null
  category?: string | null
  updatedAt?: string
  status?: 'active' | 'inactive' | 'suspended'
  config?: Record<string, any>
}

/** A single agent access level. Mirrors the server's PermissionLevel (minus None). */
export type AgentAccessLevel = 'Read' | 'Write' | 'Owner'

/** Response of the AdminApi agent-access endpoints (`.../agents/{agentObjectId}/access`). */
export interface AgentAccess {
  agentId: string
  agentName: string
  tenantId: string
  /** The user id auto-added as owner when the agent was registered. */
  createdBy: string
  ownerAccess: string[]
  writeAccess: string[]
  readAccess: string[]
}

export interface XiansAgentDeploymentsResponse {
  agents: XiansAgentDeployment[]
  pagination: {
    page: number
    pageSize: number
    totalPages: number
    totalItems: number
    hasNext: boolean
    hasPrevious: boolean
  }
}

export interface XiansAgentDeploymentDetail {
  agent: {
    id: string
    name: string
    tenant: string
    createdBy: string
    createdAt: string
    ownerAccess: string[]
    readAccess: string[]
    writeAccess: string[]
    systemScoped: boolean
    onboardingJson: any | null
    description: string | null
    summary: string | null
    version: string | null
    author: string | null
    category?: string | null
    samplePrompts?: string[] | null
  }
  definitions: Array<{
    id: string
    workflowType: string
    agent: string
    name: string | null
    hash: string
    source: string
    markdown: string
    activityDefinitions: any[]
    parameterDefinitions: Array<{
      name: string
      type: string
      description?: string
      optional?: boolean
    }>
    createdAt: string
    updatedAt: string
    createdBy: string
    tenant: string
    systemScoped: boolean
    activable?: boolean
    /** Chat-eligible built-in / supervisor workflow. New workflows set this true. */
    isBuiltIn?: boolean
    summary?: string | null
    onboardingJson?: any | null
  }>
}

// Agent Activation types
export interface XiansAgentActivation {
  id: string
  tenantId: string
  name: string
  agentName: string
  description?: string
  participantId?: string
  workflowConfiguration?: {
    workflows: Array<{
      workflowType: string
      inputs?: Array<{
        name: string
        value: string
      }>
    }>
  } | null
  workflowIds?: string[]
  isActive: boolean
  activatedAt?: string | null
  deactivatedAt?: string | null
  createdAt: string
  createdBy: string
}

/** Who may use an activation's share link. The platform stores and checks it. */
export type ActivationShareAudience = 'signed-in' | 'email-domain' | 'existing-access'

export const ACTIVATION_SHARE_AUDIENCES: readonly ActivationShareAudience[] = [
  'signed-in',
  'email-domain',
  'existing-access',
]

/** An activation's share as the platform returns it. `secret` is null while sharing is off. */
export interface ActivationShare {
  activationId: string
  agentName: string
  activationName: string
  audience: ActivationShareAudience
  domains: string[]
  enabled: boolean
  secret: string | null
  updatedAt?: string | null
}

export interface UpdateActivationShareRequest {
  audience: ActivationShareAudience
  domains: string[]
  enabled: boolean
}

/** A resolved share secret. Studio keeps `tenantId` on the server and never sends it to the browser. */
export interface ShareResolution {
  tenantId: string
  agentName: string
  activationName: string
  active: boolean
}

export interface CreateAgentActivationRequest {
  name: string
  agentName: string
  description?: string
  participantId?: string
  workflowConfiguration?: {
    workflows: Array<{
      workflowType: string
      inputs?: Array<{
        name: string
        value: string
      }>
    }>
  }
}

// Conversation types
/** @public Xians backend conversation contract. */
export interface XiansConversation {
  id: string
  tenantId: string
  agentId: string
  userId: string
  status: 'active' | 'completed' | 'failed'
  createdAt: string
  updatedAt: string
}

// Messaging/Topic types
export interface XiansTopic {
  scope: string | null  // null scope represents "General Discussions"
  lastMessageAt?: string
  messageCount?: number
}

export interface XiansTopicsResponse {
  topics: XiansTopic[]
  pagination: {
    page: number
    pageSize: number
    total: number
    hasMore: boolean
  }
}

// Message History types
export interface XiansMessage {
  id: string
  threadId: string
  requestId: string
  tenantId: string
  createdAt: string
  updatedAt: string
  createdBy: string
  direction: 'Incoming' | 'Outgoing'
  text: string
  status: string | null
  data: any
  participantId: string
  scope: string | null
  hint: string | null
  taskId?: string | null
  workflowId: string
  workflowType: string
  messageType: string
  origin: string | null
  /** Embedded feedback from history API */
  feedback?: {
    starRating: number
    reasonCategory?: string | null
    comment?: string | null
    submittedBy: string
    submittedAt: string
  } | null
}

// API returns array of messages directly, not wrapped
export type XiansMessageHistoryResponse = XiansMessage[]

// Send Message types
export interface SendMessageRequest {
  agentName: string
  activationName: string
  participantId: string
  text: string
  topic?: string
  data?: any
  type?: number  // 0 for Chat, 1 for Data
  requestId?: string
  hint?: string
  authorization?: string
  origin?: string
}

export interface SendMessageResponse {
  id: string
  threadId: string
  requestId: string
  createdAt: string
  status: string
}

// SSE Message types
export interface SSEMessageEvent {
  type: 'message'
  data: XiansMessage
}

export interface SSEHeartbeatEvent {
  type: 'heartbeat'
  data: {
    timestamp: string
  }
}

/** @public SSE event union for the Xians listen stream. */
export type SSEEvent = SSEMessageEvent | SSEHeartbeatEvent

/** @public */
export interface SSEListenParams {
  tenantId: string
  agentName: string
  activationName: string
  participantId: string
  heartbeatSeconds?: number
}

// Common pagination
export interface PaginatedResponse<T> {
  data: T[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

// Tenant Stats types
export interface XiansTenantStats {
  tasks: {
    pending: number
    completed: number
    timedOut: number
    cancelled: number
    total: number
  }
  messages: {
    activeUsers: number
    totalMessages: number
  }
}

// Common API response wrapper
/** @public Generic Xians API response envelope. */
export interface XiansApiResponse<T> {
  success: boolean
  data: T
  error?: {
    code: string
    message: string
    details?: any
  }
}
