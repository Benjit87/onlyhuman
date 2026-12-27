// @Linter: ?Parsed -> lint -> diagnostics
import { collectSymbols, importsOf, parsePointer } from './definition.ts'
import type { Diagnostic, Node, Parsed, Severity, Token } from './types.ts'
import { PREFIXES } from './types.ts'

export interface LintOptions {
  // pass when the file is on disk: enables missing-robot, missing-human, broken-pointer and unresolved-import,
  // and makes edit-marker an error in a *.bot
  file?: {
    path: string
    siblingExists: boolean // x.human <-> x.bot
    // line count of the file a [path] points to, undefined if it is missing.
    // leave out when there is no project root, only pointer syntax is checked
    lineCount?: (pointerPath: string) => number | undefined
    // parsed spec an import line names, undefined if it is missing. Only that spec, its own imports are not followed.
    resolveImport?: (name: string) => Parsed | undefined
  }
}

const OPERATORS = ['arrow', 'plus', 'equals']

export function lint(parsed: Parsed, options: LintOptions = {}): Diagnostic[] {
  const out: Diagnostic[] = []
  const add = (rule: string, severity: Severity, t: { line: number; col: number; length: number }, message: string) =>
    out.push({ rule, severity, line: t.line, col: t.col, length: t.length, message })

  const invalidImportLines = new Set<number>()
  for (const node of parsed.nodes) {
    const first = node.tokens[0]
    const span = { line: node.line, col: 0, length: Math.max(first.col + first.length, 1) }

    if (/\t/.test(node.indent) || node.indent.length % 2 !== 0) {
      add('bad-indent', 'error', { line: node.line, col: 0, length: node.indent.length }, 'indent must be 2 spaces per level')
    } else if (node.parent && node.depth > node.parent.depth + 1) {
      add('indent-jump', 'error', span, `indented ${node.depth - node.parent.depth} levels under its parent, expected 1`)
    }

    // Valid declarations already have an import token. Diagnose incomplete ones even on child lines.
    const [keyword, file, next] = first.kind === 'bullet' ? node.tokens.slice(1) : node.tokens
    const invalidImport = keyword?.kind === 'word' && keyword.text === 'import' &&
      file?.kind === 'word' && !file.text.includes('*') &&
      (!next || next.kind === 'comment' || next.text === 'as' || next.text === '@')
    if (invalidImport) {
      invalidImportLines.add(node.line)
      add('invalid-import', 'error', file, `expected import ${file.text} as @Alias`)
    } else if (node.kind === 'header') {
      const ok = (first.kind === 'prefix' && PREFIXES.includes(first.text)) || first.kind === 'comment' || first.kind === 'import'
      if (!ok) add('no-prefix', 'error', first, 'line has no - and no prefix (@ $ ? # //)')
    } else if (!node.parent) {
      add('orphan-child', 'error', first, '- line has no header above it')
    }

    if (node.kind === 'child' && node.tokens[1]?.kind === 'dash') {
      const content = node.tokens.slice(2).filter((t) => t.kind !== 'comment' && t.kind !== 'comment_sentence')
      if (content.length) add('repeated-bullet', 'error', node.tokens[1], 'nest children with 2-space indentation; a listed dash must stand alone')
    }

    checkOperators(node, add)
  }

  let previousPrefixHeader: Token | undefined
  let childSincePrevious = false
  for (const node of parsed.nodes) {
    if (node.kind === 'child') {
      childSincePrevious = true
      continue
    }
    const token = node.kind === 'header' ? node.token : undefined
    if (token?.kind !== 'prefix') continue
    if (previousPrefixHeader && !childSincePrevious) {
      add('consecutive-header', 'error', previousPrefixHeader, 'header must have at least one child line before the next header')
    }
    previousPrefixHeader = token
    childSincePrevious = false
  }

  const aliased = new Map<string, { name: string; keys: Set<string> }>()
  for (const ref of importsOf(parsed)) {
    const spec = options.file?.resolveImport?.(ref.name)
    if (options.file?.resolveImport && !spec) add('unresolved-import', 'error', ref.token, `${ref.name} does not exist`)
    const keys = new Set<string>()
    for (const s of spec ? collectSymbols(spec, false) : []) if (s.isDefinition) keys.add(s.key)
    if (!aliased.has(ref.alias)) aliased.set(ref.alias, { name: ref.name, keys }) // a repeated alias is a duplicate-definition of @alias below
  }

  const symbols = collectSymbols(parsed).filter((s) => !invalidImportLines.has(s.location.line))
  const defs = new Map<string, number>()
  const referenced = new Set<string>()
  for (const s of symbols) {
    if (s.isDefinition) {
      defs.set(s.key, (defs.get(s.key) ?? 0) + 1)
      if (defs.get(s.key)! > 1) add('duplicate-definition', 'error', s.location, `${s.key} is already defined`)
    } else if (s.qualifier) {
      if (aliased.has(s.qualifier)) referenced.add('@' + s.qualifier) // @alias.name uses the alias
    } else {
      referenced.add(s.key)
    }
  }
  for (const s of symbols) {
    if (s.qualifier) {
      const ref = aliased.get(s.qualifier)
      if (!ref) add('undefined-reference', 'error', s.location, `unknown import alias @${s.qualifier}`)
      else if (!ref.keys.has(s.key)) add('undefined-reference', 'error', s.location, `${ref.name} imported as @${s.qualifier} does not define ${s.key}`)
    } else if (!s.isDefinition && !defs.has(s.key)) {
      add('undefined-reference', 'error', s.location, `${s.key} is not defined`)
    }
  }
  const reported = new Set<string>()
  for (const s of symbols) {
    if (s.isDefinition && !referenced.has(s.key) && !reported.has(s.key)) {
      reported.add(s.key)
      add('unused-definition', 'warning', s.location, `${s.key} is defined but never referenced`)
    }
  }

  const file = options.file
  if (file && !file.siblingExists) {
    const top = { line: 1, col: 0, length: 1 }
    if (file.path.endsWith('.human')) add('missing-robot', 'warning', top, 'no sibling .bot file found')
    if (file.path.endsWith('.bot')) add('missing-human', 'warning', top, 'no sibling .human file found')
  }

  // edit-marker: a pending //edit; *.bot is an error, *.human or no file info a warning
  const inRobot = !!file?.path.endsWith('.bot')
  for (const t of parsed.tokens) {
    if (t.kind !== 'comment' || !t.edit) continue
    const marker = { line: t.line, col: t.col, length: '//edit'.length }
    if (inRobot) add('edit-marker', 'error', marker, '//edit is only written in *.human, change *.human and regenerate')
    else add('edit-marker', 'warning', marker, 'pending //edit, ask the agent to apply it')
  }

  if (inRobot) {
    for (const node of parsed.nodes) {
      const token = node.token
      if (!token) continue
      const header = node.kind === 'header' && token.kind === 'prefix'
      const name = node.tokens[2]
      const method = node.kind === 'child' && token.kind === 'percent'
        && name?.kind === 'word' && name.col === token.col + 1
      if (!header && !method) continue

      // A draft can be unlinked. Ignore ordinary bracketed text such as [optional].
      for (const t of node.tokens) {
        if (t.kind !== 'word' || !t.text.startsWith('[')) continue
        const ptr = parsePointer(t)
        if (!ptr) {
          if (t.text.includes('][') || /^\[[^\]]*(?:\/|\.\w+)/.test(t.text)) {
            add('broken-pointer', 'warning', t, 'expected [path][line] with a positive line number')
          }
          continue
        }
        if (!file?.lineCount) continue
        const count = file.lineCount(ptr.path)
        if (count === undefined) add('broken-pointer', 'warning', t, `${ptr.path} does not exist`)
        else if (ptr.line > count) {
          add('broken-pointer', 'warning', t, `${ptr.path} has ${count} lines, no line ${ptr.line}`)
        }
      }
    }
  }

  return out.sort((a, b) => a.line - b.line || a.col - b.col)
}

function checkOperators(
  node: Node,
  add: (rule: string, severity: Severity, t: Token, message: string) => void,
) {
  // only the part before a comment counts
  const ci = node.tokens.findIndex((t) => t.kind === 'comment')
  const toks = ci === -1 ? node.tokens : node.tokens.slice(0, ci)
  const isOperand = (t?: Token) => !!t && t.kind !== 'bullet' && !OPERATORS.includes(t.kind)
  // an operator alone on its line is a listing of the operator, e.g `- ->` under $Token
  if (toks.filter((t) => t.kind !== 'bullet').length === 1) return
  toks.forEach((t, i) => {
    if (!OPERATORS.includes(t.kind)) return
    if (!isOperand(toks[i - 1])) add('dangling-operator', 'error', t, `${t.text} has no left operand`)
    else if (!isOperand(toks[i + 1])) add('dangling-operator', 'error', t, `${t.text} has no right operand`)
  })
}
