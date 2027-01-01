import { useCallback, useEffect, useState } from 'react';
import { errorText } from './ui';

// Loads data with `loader`, and runs actions that reload it afterwards
export default function useAction(loader) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState('');

  const reload = useCallback(() => loader().then(setData).catch((e) => setMessage(errorText(e))), [loader]);
  useEffect(() => { reload(); }, [reload]);

  const run = async (action, success) => {
    setMessage('');
    try {
      await action();
      setMessage(success);
      await reload();
      return true;
    } catch (e) {
      setMessage(errorText(e));
      return false;
    }
  };
  return { data, message, run, reload };
}
