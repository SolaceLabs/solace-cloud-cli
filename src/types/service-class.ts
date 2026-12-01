export interface LimitClassUsage {
  inUse?: number
  limit?: number
}

export interface ServiceClass {
  brokerScalingTier?: string
  highAvailabilityCapable?: boolean
  id: string
  limits?: LimitClassUsage[]
  maxNumberVpns?: number
  name?: string
  type?: string
  vpnConnections?: number
  vpnMaxSpoolSize?: number
}

export interface ServiceClassListApiResponse {
  data: ServiceClass[]
  meta?: {
    additionalProp?: Record<string, unknown>
  }
}
