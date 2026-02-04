import { promises as fs } from 'fs'
import { join } from 'path'
import type { CircuitBreakerConfig, CircuitState, ProviderCircuitState } from '../types/circuit-breaker.js'

const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 3,
  sleepWindowMs: 5 * 60 * 1000,
  statePath: join(process.env.HOME!, '.lingling/providers/state.json')
}

export class CircuitBreaker {
  private config: CircuitBreakerConfig
  private providerId: string
  private state: ProviderCircuitState

  constructor(providerId: string, config?: Partial<CircuitBreakerConfig>) {
    this.providerId = providerId
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.state = this.getInitialState()
  }

  private getInitialState(): ProviderCircuitState {
    return {
      providerId: this.providerId,
      state: 'CLOSED' as CircuitState,
      failures: 0
    }
  }

  async loadState(): Promise<void> {
    try {
      const data = await fs.readFile(this.config.statePath, 'utf-8')
      const allStates: Record<string, ProviderCircuitState> = JSON.parse(data)
      const saved = allStates[this.providerId]
      if (saved) {
        this.state = saved
        this.checkRecoveryEligible()
      }
    } catch {
      this.state = this.getInitialState()
    }
  }

  async saveState(): Promise<void> {
    try {
      await fs.mkdir(join(process.env.HOME!, '.lingling/providers'), { recursive: true })
      let allStates: Record<string, ProviderCircuitState> = {}
      try {
        const data = await fs.readFile(this.config.statePath, 'utf-8')
        allStates = JSON.parse(data)
      } catch {}
      allStates[this.providerId] = this.state
      await fs.writeFile(this.config.statePath, JSON.stringify(allStates, null, 2))
    } catch {}
  }

  private checkRecoveryEligible(): void {
    if (this.state.state !== 'OPEN' || !this.state.nextRetryAt) return
    const now = Date.now()
    if (now >= this.state.nextRetryAt) {
      this.state.state = 'HALF_OPEN' as CircuitState
      this.saveState()
    }
  }

  recordSuccess(): void {
    this.state.failures = 0
    if (this.state.state === 'HALF_OPEN') {
      this.state.state = 'CLOSED' as CircuitState
    }
    this.state.lastFailureTime = undefined
    this.state.openedAt = undefined
    this.state.nextRetryAt = undefined
    this.saveState()
  }

  recordFailure(): void {
    this.state.failures++
    this.state.lastFailureTime = Date.now()

    if (this.state.failures >= this.config.failureThreshold) {
      this.openCircuit()
    }

    this.saveState()
  }

  private openCircuit(): void {
    this.state.state = 'OPEN' as CircuitState
    this.state.openedAt = Date.now()
    this.state.nextRetryAt = Date.now() + this.config.sleepWindowMs
  }

  allowRequest(): boolean {
    this.checkRecoveryEligible()
    return this.state.state !== 'OPEN'
  }

  getState(): ProviderCircuitState {
    return { ...this.state }
  }

  getStateValue(): CircuitState {
    this.checkRecoveryEligible()
    return this.state.state as CircuitState
  }

  getFailureCount(): number {
    return this.state.failures
  }

  isTestRequest(): boolean {
    return this.state.state === 'HALF_OPEN'
  }
}