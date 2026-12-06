/**
 * Test helper: the automated accessibility scan (M13, MOB-PRIN-50).
 *
 * Every control a screen reader can reach (anything pressable) must say what it is (a role)
 * and what it does (a label, or text inside it). Use after rendering a screen or component:
 *
 *   expect(unlabelledControls(screen.root)).toEqual([]);
 */

type HostNode = {
  type: unknown;
  props: Record<string, unknown>;
  children?: (HostNode | string)[];
};

function isNode(value: unknown): value is HostNode {
  return typeof value === 'object' && value !== null && 'props' in value;
}

function textInside(node: HostNode): string {
  return (node.children ?? [])
    .map((child) => (typeof child === 'string' ? child : isNode(child) ? textInside(child) : ''))
    .join(' ')
    .trim();
}

function isControl(node: HostNode): boolean {
  return typeof node.props.onClick === 'function' || typeof node.props.onResponderRelease === 'function';
}

function describeControl(node: HostNode): string {
  const id = node.props.testID;
  return typeof id === 'string' ? `testID=${id}` : `${String(node.type)} "${textInside(node).slice(0, 30)}"`;
}

/** Controls missing a role or a name, described for the failure message. */
export function unlabelledControls(root: unknown): string[] {
  const problems: string[] = [];
  const visit = (node: unknown) => {
    if (!isNode(node)) return;
    if (isControl(node) && node.props.accessibilityElementsHidden !== true) {
      const role = node.props.accessibilityRole ?? node.props.role;
      const label = node.props.accessibilityLabel ?? node.props['aria-label'] ?? textInside(node);
      if (!role) problems.push(`${describeControl(node)}: no role`);
      if (!label) problems.push(`${describeControl(node)}: no label`);
    }
    (node.children ?? []).forEach(visit);
  };
  visit(root);
  return problems;
}
