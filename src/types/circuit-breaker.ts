export enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN'
}

export interface ProviderCircuitState {
  state: CircuitState
  failures: number
  lastFailureTime?: number
  openedAt?: number
  nextRetryAt?: number
  providerId: string
}

export interface CircuitBreakerConfig {
  failureThreshold: number
  sleepWindowMs: number
  statePath: string
}

export interface CircuitBreakerOptions {
  providerId: string
  config?: Partial<CircuitBreakerConfig>
}