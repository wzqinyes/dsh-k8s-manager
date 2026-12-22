/** Strict argument validation for model-supplied tool arguments. */
import { KubeError } from './errors.js'
import { MAX_TIMEOUT_SECONDS } from './config.js'

export function invalidArgs(message) {
  throw new KubeError(`Invalid arguments: ${message}`, { code: 'INVALID_ARGUMENTS' })
}

const invalid = invalidArgs

/** Ensure arguments are a plain object and only use declared parameter names. */
export function argsObject(args, allowedKeys) {
  if (args === undefined || args === null) args = {}
  if (typeof args !== 'object' || Array.isArray(args)) invalid('expected an object of named arguments.')
  for (const key of Object.keys(args)) {
    if (!allowedKeys.includes(key)) {
      invalid(`unknown parameter "${key}". Allowed parameters: ${allowedKeys.join(', ')}.`)
    }
  }
  return args
}

/** Required or optional string with length and control-character checks. */
export function stringArg(args, key, options = {}) {
  const { required = false, defaultValue, maxLength = 1024, allowEmpty = false, description = key } = options
  const value = args[key]
  if (value === undefined || value === null) {
    if (required) invalid(`"${description}" is required.`)
    return defaultValue
  }
  if (typeof value !== 'string') invalid(`"${description}" must be a string.`)
  const trimmed = value.trim()
  if (!allowEmpty && trimmed.length === 0) {
    if (required) invalid(`"${description}" must not be empty.`)
    return defaultValue
  }
  if (trimmed.length > maxLength) invalid(`"${description}" is too long (maximum ${maxLength} characters).`)
  if (/[\u0000\r\n]/.test(trimmed)) invalid(`"${description}" must not contain NUL or newline characters.`)
  return trimmed
}

export function boolArg(args, key, defaultValue = false) {
  const value = args[key]
  if (value === undefined || value === null) return defaultValue
  if (typeof value !== 'boolean') invalid(`"${key}" must be true or false.`)
  return value
}

export function integerArg(args, key, options = {}) {
  const { required = false, defaultValue, min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER, description = key } = options
  const value = args[key]
  if (value === undefined || value === null) {
    if (required) invalid(`"${description}" is required.`)
    return defaultValue
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) invalid(`"${description}" must be an integer.`)
  if (value < min || value > max) invalid(`"${description}" must be between ${min} and ${max}.`)
  return value
}

export function enumArg(args, key, values, defaultValue) {
  const value = args[key]
  if (value === undefined || value === null) return defaultValue
  if (typeof value !== 'string' || !values.includes(value)) {
    invalid(`"${key}" must be one of: ${values.join(', ')}.`)
  }
  return value
}

export function stringArrayArg(args, key, options = {}) {
  const { required = false, maxItems = 200, maxLength = 4096, description = key } = options
  const value = args[key]
  if (value === undefined || value === null) {
    if (required) invalid(`"${description}" is required.`)
    return undefined
  }
  if (!Array.isArray(value)) invalid(`"${description}" must be an array of strings.`)
  if (required && value.length === 0) invalid(`"${description}" must contain at least one item.`)
  if (value.length > maxItems) invalid(`"${description}" contains too many items (maximum ${maxItems}).`)
  return value.map((item, index) => {
    if (typeof item !== 'string') invalid(`"${description}[${index}]" must be a string.`)
    if (item.length === 0) invalid(`"${description}[${index}]" must not be empty.`)
    if (item.length > maxLength) invalid(`"${description}[${index}]" is too long.`)
    if (/[\u0000\r\n]/.test(item)) invalid(`"${description}[${index}]" must not contain NUL or newline characters.`)
    return item
  })
}

const DNS_LABEL = /^[a-z0-9](?:[-a-z0-9]*[a-z0-9])?$/
const OBJECT_NAME = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,252}$/
const RESOURCE_TYPE = /^[A-Za-z0-9][A-Za-z0-9._/,-]{0,252}$/

export function namespaceArg(args, key = 'namespace') {
  const value = stringArg(args, key, { maxLength: 63, description: 'namespace' })
  if (value !== undefined && !DNS_LABEL.test(value)) {
    invalid(`"namespace" must be a valid Kubernetes namespace name (lowercase DNS label, at most 63 characters).`)
  }
  return value
}

export function resourceArg(args, key = 'resource') {
  const value = stringArg(args, key, { required: true, maxLength: 253, description: 'resource' })
  if (!RESOURCE_TYPE.test(value)) {
    invalid(`"${key}" must look like a Kubernetes resource type (for example pods, deployments, deployments.apps, or widgets.example.com).`)
  }
  return value
}

export function objectNameArg(args, key, options = {}) {
  const { required = false } = options
  const value = stringArg(args, key, { required, maxLength: 253, description: key === 'name' ? 'resource name' : key })
  if (value !== undefined && !OBJECT_NAME.test(value)) {
    invalid(`"${key}" is not a valid Kubernetes object name.`)
  }
  return value
}

export function containerArg(args, key = 'container') {
  const value = stringArg(args, key, { maxLength: 63, description: 'container' })
  if (value !== undefined && !DNS_LABEL.test(value)) {
    invalid(`"container" must be a valid Kubernetes container name (lowercase DNS label, at most 63 characters).`)
  }
  return value
}

export function selectorArg(args, key = 'selector') {
  const value = stringArg(args, key, { maxLength: 2048, description: key === 'selector' ? 'label selector' : key })
  if (value !== undefined && /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)) {
    invalid(`"${key}" contains unsupported control characters.`)
  }
  return value
}

export function timeoutArg(args, key = 'timeoutSeconds', defaultValue) {
  return integerArg(args, key, {
    min: 1,
    max: MAX_TIMEOUT_SECONDS,
    defaultValue,
    description: 'timeoutSeconds',
  })
}

export function validateContextName(value) {
  if (typeof value !== 'string' || value.trim() === '') return ''
  const trimmed = value.trim()
  if (trimmed.length > 253 || /[\u0000\r\n]/.test(trimmed)) {
    invalid('"context" is not a valid kube context name.')
  }
  return trimmed
}

export function validateNamespaceValue(value) {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (trimmed === '') return ''
  if (!DNS_LABEL.test(trimmed)) invalid(`"namespace" must be a valid Kubernetes namespace name (lowercase DNS label, at most 63 characters).`)
  return trimmed
}

/** Validate and normalize a manifest string for k8s_apply. */
export function manifestArg(args, key = 'manifest') {
  const value = args[key]
  if (typeof value !== 'string' || value.trim() === '') invalid('"manifest" must be a non-empty YAML or JSON string.')
  if (value.length > 2_000_000) invalid('"manifest" is too large (maximum 2,000,000 characters).')
  if (value.includes('\u0000')) invalid('"manifest" must not contain NUL characters.')
  return value
}

/** Validate and normalize a patch string for k8s_patch. */
export function patchArg(args, key = 'patch') {
  const value = args[key]
  if (typeof value !== 'string' || value.trim() === '') invalid('"patch" must be a non-empty JSON or YAML string.')
  if (value.length > 262144) invalid('"patch" is too large (maximum 262,144 characters).')
  if (value.includes('\u0000')) invalid('"patch" must not contain NUL characters.')
  return value
}

export function dryRunArg(args, key = 'dryRun') {
  return enumArg(args, key, ['none', 'client', 'server'], 'none')
}

/** Convert a validated resource and name to kubectl's `resource/name` positional form. */
export function resourceRef(resource, name) {
  return `${resource}/${name}`
}
