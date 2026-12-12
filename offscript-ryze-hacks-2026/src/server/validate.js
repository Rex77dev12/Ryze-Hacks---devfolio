// Small strict validator: unknown fields are rejected, every field is typed
// and bounded. Returns an error string or null.
export function validate(value, schema, path = 'body') {
  if (schema.type === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return `${path} must be an object`;
    for (const k of Object.keys(value)) if (!(k in schema.fields)) return `${path}.${k} is not allowed`;
    for (const [k, f] of Object.entries(schema.fields)) {
      if (value[k] === undefined) {
        if (f.required) return `${path}.${k} is required`;
        continue;
      }
      const err = validate(value[k], f, `${path}.${k}`);
      if (err) return err;
    }
    return null;
  }
  if (value === null) return schema.nullable ? null : `${path} must not be null`;
  switch (schema.type) {
    case 'string':
      if (typeof value !== 'string') return `${path} must be a string`;
      if (schema.maxLength != null && value.length > schema.maxLength) return `${path} is too long`;
      if (schema.pattern && !schema.pattern.test(value)) return `${path} has an invalid format`;
      if (schema.enum && !schema.enum.includes(value)) return `${path} is not an allowed value`;
      return null;
    case 'integer':
      return Number.isInteger(value) && value >= 0 && value < 1e9 ? null : `${path} must be a whole number`;
    case 'boolean':
      return typeof value === 'boolean' ? null : `${path} must be true or false`;
    case 'array':
      if (!Array.isArray(value)) return `${path} must be a list`;
      if (value.length > schema.maxItems) return `${path} has too many items`;
      for (let i = 0; i < value.length; i += 1) {
        const err = validate(value[i], schema.items, `${path}[${i}]`);
        if (err) return err;
      }
      return null;
    default:
      return `${path} has an unknown schema`;
  }
}

const str = (pattern, extra = {}) => ({ type: 'string', pattern, maxLength: 80, ...extra });
const SCENARIO_ID = str(/^sc_[A-Za-z0-9_-]{12}$/, { required: true });
const REVISION = { type: 'integer', required: true };
const REQUEST_ID = str(/^[A-Za-z0-9_-]{8,64}$/, { required: true });

export const SCHEMAS = {
  createSession: {
    type: 'object',
    fields: {
      family: { type: 'string', enum: ['dns', 'gateway', 'service'] },
      demo: { type: 'boolean' },
    },
  },
  action: {
    type: 'object',
    fields: {
      scenarioId: SCENARIO_ID,
      revision: REVISION,
      requestId: REQUEST_ID,
      action: {
        type: 'object',
        required: true,
        fields: {
          type: { type: 'string', enum: ['probe', 'preview'], required: true },
          nodeId: str(/^[a-z0-9-]{1,32}$/),
          probe: { type: 'string', enum: ['config', 'resolve', 'reach', 'service'] },
          changeId: str(/^c\d{1,2}$/),
        },
      },
    },
  },
  hint: {
    type: 'object',
    fields: {
      scenarioId: SCENARIO_ID,
      revision: REVISION,
      requestId: REQUEST_ID,
      question: { type: 'string', maxLength: 280 },
      preference: { type: 'string', enum: ['brief', 'step-by-step'] },
    },
  },
  submit: {
    type: 'object',
    fields: {
      scenarioId: SCENARIO_ID,
      revision: REVISION,
      requestId: REQUEST_ID,
      answer: {
        type: 'object',
        required: true,
        fields: {
          diagnosisId: str(/^[a-z-]{2,40}$/, { nullable: true }),
          evidence: { type: 'array', maxItems: 6, items: str(/^r\d{1,6}$/) },
          changeIds: { type: 'array', maxItems: 2, items: str(/^c\d{1,2}$/) },
          predictionId: str(/^[a-z-]{2,40}$/, { nullable: true }),
        },
      },
    },
  },
  advance: {
    type: 'object',
    fields: {
      revision: REVISION,
      requestId: REQUEST_ID,
      to: { type: 'string', enum: ['practice', 'transfer', 'review', 'retry'], required: true },
    },
  },
};
