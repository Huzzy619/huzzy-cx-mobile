import { AskKoraButton } from '@/features/assistant';
import { tabStack } from '@/features/shell';

export default tabStack('alerts', { headerRight: () => <AskKoraButton /> });
