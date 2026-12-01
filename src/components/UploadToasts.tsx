export interface UploadTask {
  id: string;
  name: string;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

export default function UploadToasts({ tasks, onDismiss }: {
  tasks: UploadTask[];
  onDismiss: (id: string) => void;
}) {
  if (!tasks.length) return null;
  return (
    <div className="toasts">
      {tasks.map((t) => (
        <div key={t.id} className={'toast ' + t.status}>
          <div className="toast-head">
            <span className="toast-name">{t.name}</span>
            {t.status !== 'uploading' && (
              <button className="toast-close" onClick={() => onDismiss(t.id)}>×</button>
            )}
          </div>
          {t.status === 'uploading' && (
            <>
              <div className="toast-bar"><span style={{ width: Math.round(t.progress * 100) + '%' }} /></div>
              <div className="toast-meta">{Math.round(t.progress * 100)}%</div>
            </>
          )}
          {t.status === 'done' && <div className="toast-meta ok">上传完成</div>}
          {t.status === 'error' && <div className="toast-meta err">{t.error || '上传失败'}</div>}
        </div>
      ))}
    </div>
  );
}
