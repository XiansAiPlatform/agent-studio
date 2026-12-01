/**
 * Xians Server API - Agents
 * 
 * Methods for agent-related API calls
 */

import { XiansClient } from './client'
import { decodeAgentNameParam, encodeAgentNamePath, normalizeAgentName } from './agent-name'
import { XiansAgent, CreateAgentRequest, PaginatedResponse, XiansAgentTemplate, XiansAgentDeployment, XiansAgentDeploymentsResponse, XiansAgentActivation, CreateAgentActivationRequest, XiansAgentDeploymentDetail, AgentAccess, AgentAccessLevel, ActivationShare, UpdateActivationShareRequest, ShareResolution } from './types'

export class XiansAgentsApi {
  constructor(private client: XiansClient) {}

  /**
   * List agents for a tenant
   * GET /api/v1/admin/tenants/{tenantId}/agents
   */
  async listAgents(
    tenantId: string,
    params?: {
      page?: number
      pageSize?: number
      status?: string
    }
  ): Promise<PaginatedResponse<XiansAgent>> {
    const query = new URLSearchParams()
    if (params?.page) query.set('page', params.page.toString())
    if (params?.pageSize) query.set('pageSize', params.pageSize.toString())
    if (params?.status) query.set('status', params.status)

    const queryString = query.toString()
    const path = `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agents${queryString ? `?${queryString}` : ''}`
    
    return this.client.get<PaginatedResponse<XiansAgent>>(path)
  }

  /**
   * Get a specific agent
   * GET /api/v1/admin/tenants/{tenantId}/agents/{agentId}
   */
  async getAgent(tenantId: string, agentId: string): Promise<XiansAgent> {
    return this.client.get<XiansAgent>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agents/${encodeAgentNamePath(agentId)}`
    )
  }

  /**
   * Create a new agent
   * POST /api/v1/admin/tenants/{tenantId}/agents
   */
  async createAgent(
    tenantId: string,
    data: CreateAgentRequest
  ): Promise<XiansAgent> {
    return this.client.post<XiansAgent>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agents`,
      data
    )
  }

  /**
   * Update an agent
   * PATCH /api/v1/admin/tenants/{tenantId}/agents/{agentId}
   */
  async updateAgent(
    tenantId: string,
    agentId: string,
    data: Partial<CreateAgentRequest>
  ): Promise<XiansAgent> {
    return this.client.patch<XiansAgent>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agents/${encodeAgentNamePath(agentId)}`,
      data
    )
  }

  /**
   * Delete an agent
   * DELETE /api/v1/admin/tenants/{tenantId}/agents/{agentId}
   */
  async deleteAgent(tenantId: string, agentId: string): Promise<void> {
    return this.client.delete<void>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agents/${encodeAgentNamePath(agentId)}`
    )
  }

  /**
   * List Available Agents (SystemScoped agents)
   * GET /api/v1/admin/agentTemplates
   * No X-Tenant-Id header required
   */
  async listAgentTemplates(
    params?: {
      basicDataOnly?: boolean
    }
  ): Promise<XiansAgentTemplate[]> {
    const query = new URLSearchParams()
    if (params?.basicDataOnly !== undefined) {
      query.set('basicDataOnly', params.basicDataOnly.toString())
    }

    const queryString = query.toString()
    const path = `/api/v1/admin/agentTemplates${queryString ? `?${queryString}` : ''}`
    
    return this.client.get<XiansAgentTemplate[]>(path)
  }

  /**
   * List agent deployments for a tenant
   * GET /api/v1/admin/tenants/{tenantId}/agentDeployments
   */
  async listAgentDeployments(
    tenantId: string,
    params?: {
      page?: number
      pageSize?: number
      status?: string
    }
  ): Promise<XiansAgentDeploymentsResponse> {
    const searchParams = new URLSearchParams({
      page: String(params?.page ?? 1),
      pageSize: String(params?.pageSize ?? 100),
    })
    if (params?.status) searchParams.set('status', params.status)
    const path = `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentDeployments?${searchParams.toString()}`
    return this.client.get<XiansAgentDeploymentsResponse>(path)
  }

  /**
   * Get agent deployment details by agent name
   * GET /api/v1/admin/tenants/{tenantId}/agentDeployments/{agentName}
   */
  async getAgentDeployment(
    tenantId: string,
    agentName: string
  ): Promise<XiansAgentDeploymentDetail> {
    return this.client.get<XiansAgentDeploymentDetail>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentDeployments/${encodeAgentNamePath(agentName)}`
    )
  }

  /**
   * Deploy an agent template to a tenant
   * POST /api/v1/admin/agentTemplates/{templateObjectId}/deploy
   */
  async deployAgentTemplate(
    templateObjectId: string,
    tenantId: string
  ): Promise<any> {
    const path = `/api/v1/admin/agentTemplates/${encodeURIComponent(templateObjectId)}/deploy?tenantId=${encodeURIComponent(tenantId)}`
    return this.client.post<any>(path)
  }

  /**
   * Delete an agent deployment
   * DELETE /api/v1/admin/tenants/{tenantId}/agentDeployments/{agentName}
   */
  async deleteAgentDeployment(
    tenantId: string,
    agentName: string,
    options?: { forceDelete?: boolean }
  ): Promise<void> {
    const query = options?.forceDelete ? '?forceDelete=true' : ''
    return this.client.delete<void>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentDeployments/${encodeAgentNamePath(agentName)}${query}`
    )
  }

  /**
   * Promote a running tenant-scoped agent deployment into a new system-scoped template.
   * The source deployment is left untouched; a new template agent is created as a copy.
   * System administrators only.
   * POST /api/v1/admin/tenants/{tenantId}/agentDeployments/{agentName}/promote-to-template
   */
  async promoteAgentToTemplate(
    tenantId: string,
    agentName: string
  ): Promise<XiansAgent> {
    return this.client.post<XiansAgent>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentDeployments/${encodeAgentNamePath(agentName)}/promote-to-template`
    )
  }

  /**
   * Get an agent's owner / write / read access lists.
   * GET /api/v1/admin/tenants/{tenantId}/agents/{agentId}/access
   */
  async getAgentAccess(tenantId: string, agentId: string): Promise<AgentAccess> {
    return this.client.get<AgentAccess>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agents/${encodeAgentNamePath(agentId)}/access`
    )
  }

  /**
   * Add a user to an agent's access at the given level (moving them if already present).
   * POST /api/v1/admin/tenants/{tenantId}/agents/{agentId}/access/users
   */
  async addAgentAccessUser(
    tenantId: string,
    agentId: string,
    userId: string,
    level: AgentAccessLevel
  ): Promise<AgentAccess> {
    return this.client.post<AgentAccess>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agents/${encodeAgentNamePath(agentId)}/access/users`,
      { userId, level }
    )
  }

  /**
   * Change an existing user's access level for an agent.
   * PATCH /api/v1/admin/tenants/{tenantId}/agents/{agentId}/access/users/{userId}
   */
  async updateAgentAccessUser(
    tenantId: string,
    agentId: string,
    userId: string,
    level: AgentAccessLevel
  ): Promise<AgentAccess> {
    return this.client.patch<AgentAccess>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agents/${encodeAgentNamePath(agentId)}/access/users/${encodeURIComponent(userId)}`,
      { level }
    )
  }

  /**
   * Remove a user from every access level for an agent.
   * DELETE /api/v1/admin/tenants/{tenantId}/agents/{agentId}/access/users/{userId}
   */
  async removeAgentAccessUser(
    tenantId: string,
    agentId: string,
    userId: string
  ): Promise<AgentAccess> {
    return this.client.delete<AgentAccess>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agents/${encodeAgentNamePath(agentId)}/access/users/${encodeURIComponent(userId)}`
    )
  }

  /**
   * Create an agent deployment from a template (deprecated - use deployAgentTemplate)
   * POST /api/v1/admin/tenants/{tenantId}/agentDeployments
   */
  async createAgentDeployment(
    tenantId: string,
    data: {
      agentId: string
      name: string
      description?: string
      config?: Record<string, any>
    }
  ): Promise<XiansAgentDeployment> {
    return this.client.post<XiansAgentDeployment>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentDeployments`,
      data
    )
  }

  /**
   * Create an agent activation (instance)
   * POST /api/v1/admin/tenants/{tenantId}/agentActivations
   */
  async createActivation(
    tenantId: string,
    data: CreateAgentActivationRequest
  ): Promise<XiansAgentActivation> {
    return this.client.post<XiansAgentActivation>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentActivations`,
      {
        ...data,
        name: normalizeAgentName(data.name),
        agentName: normalizeAgentName(data.agentName),
      }
    )
  }

  /**
   * List agent activations for a tenant
   * GET /api/v1/admin/tenants/{tenantId}/agentActivations
   */
  async listActivations(
    tenantId: string,
    params?: {
      page?: number
      pageSize?: number
      agentName?: string
      status?: string
    }
  ): Promise<PaginatedResponse<XiansAgentActivation>> {
    const query = new URLSearchParams()
    if (params?.page) query.set('page', params.page.toString())
    if (params?.pageSize) query.set('pageSize', params.pageSize.toString())
    if (params?.agentName) query.set('agentName', decodeAgentNameParam(params.agentName))
    if (params?.status) query.set('status', params.status)

    const queryString = query.toString()
    const path = `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentActivations${queryString ? `?${queryString}` : ''}`
    
    return this.client.get<PaginatedResponse<XiansAgentActivation>>(path)
  }

  /**
   * Activate an agent activation
   * POST /api/v1/admin/tenants/{tenantId}/agentActivations/{activationId}/activate
   */
  async activateActivation(
    tenantId: string,
    activationId: string,
    workflowConfiguration?: any
  ): Promise<void> {
    return this.client.post<void>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentActivations/${encodeURIComponent(activationId)}/activate`,
      { workflowConfiguration }
    )
  }

  /**
   * Deactivate an agent activation
   * POST /api/v1/admin/tenants/{tenantId}/agentActivations/{activationId}/deactivate
   */
  async deactivateActivation(
    tenantId: string,
    activationId: string
  ): Promise<void> {
    return this.client.post<void>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentActivations/${encodeURIComponent(activationId)}/deactivate`
    )
  }

  /**
   * Update an agent activation
   * PUT /api/v1/admin/tenants/{tenantId}/agentActivations/{activationId}
   */
  async updateActivation(
    tenantId: string,
    activationId: string,
    data: {
      name?: string
      description?: string
      participantId?: string
      workflowConfiguration?: any
    }
  ): Promise<XiansAgentActivation> {
    return this.client.put<XiansAgentActivation>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentActivations/${encodeURIComponent(activationId)}`,
      {
        ...data,
        name: data.name != null ? normalizeAgentName(data.name) : data.name,
      }
    )
  }

  /**
   * Get an activation's share, including the current secret
   * GET /api/v1/admin/tenants/{tenantId}/agentActivations/{activationId}/share
   */
  async getActivationShare(tenantId: string, activationId: string): Promise<ActivationShare> {
    return this.client.get<ActivationShare>(this.sharePath(tenantId, activationId))
  }

  /**
   * Save an activation's share audience, domains, and on or off
   * PUT /api/v1/admin/tenants/{tenantId}/agentActivations/{activationId}/share
   */
  async updateActivationShare(
    tenantId: string,
    activationId: string,
    data: UpdateActivationShareRequest
  ): Promise<ActivationShare> {
    return this.client.put<ActivationShare>(this.sharePath(tenantId, activationId), data)
  }

  /**
   * Replace an activation's share secret; the old link stops working
   * POST /api/v1/admin/tenants/{tenantId}/agentActivations/{activationId}/share/reset
   */
  async resetActivationShare(tenantId: string, activationId: string): Promise<ActivationShare> {
    return this.client.post<ActivationShare>(`${this.sharePath(tenantId, activationId)}/reset`)
  }

  /**
   * Resolve a share secret for a signed-in visitor. Rejects with 403 when the
   * secret is unknown, off, replaced, or the visitor is outside the audience.
   * POST /api/v1/admin/shares/resolve
   */
  async resolveShare(secret: string, visitor: string): Promise<ShareResolution> {
    return this.client.post<ShareResolution>('/api/v1/admin/shares/resolve', { secret, visitor })
  }

  private sharePath(tenantId: string, activationId: string): string {
    return `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentActivations/${encodeURIComponent(activationId)}/share`
  }

  /**
   * Delete an agent activation
   * DELETE /api/v1/admin/tenants/${tenantId}/agentActivations/{activationId}
   */
  async deleteActivation(
    tenantId: string,
    activationId: string
  ): Promise<void> {
    return this.client.delete<void>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/agentActivations/${encodeURIComponent(activationId)}`
    )
  }
}
