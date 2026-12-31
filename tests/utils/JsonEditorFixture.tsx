type EditorProps = {
  value: string;
  onChange: (text: string) => void;
  id?: string;
  readOnly?: boolean;
};

const editor = (attributes: (props: EditorProps) => Record<string, unknown>) =>
  function JsonEditor(props: EditorProps) {
    return (
      <textarea
        {...attributes(props)}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    );
  };

export const tagged = editor(() => ({ "data-testid": "json-editor" }));
export const raw = editor(() => ({ "aria-label": "raw-config" }));
export const identified = editor(({ id }) => ({ id }));
export const pi = editor(({ id, readOnly }) => ({ id, readOnly }));
export const preview = ({ value }: { value: string }) => <textarea readOnly value={value} />;
