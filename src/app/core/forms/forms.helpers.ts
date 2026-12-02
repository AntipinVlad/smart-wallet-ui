import { isFieldTree, type FieldTree, type ValidationError } from '@angular/forms/signals';

export function serverError(
  fieldTree: FieldTree<unknown>,
  kind: string,
  message: string,
): ValidationError.WithOptionalFieldTree {
  return { kind, message, fieldTree };
}

export function fieldByName<TModel extends object>(
  form: FieldTree<TModel>,
  name: string,
): FieldTree<unknown> | null {
  const child: unknown = Reflect.get(form, name);
  return isFieldTree(child) ? child : null;
}
