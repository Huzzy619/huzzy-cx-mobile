import { AskKoraButton } from '@/features/assistant';
import { tabStack } from '@/features/shell';

export default tabStack('desk', { headerRight: () => <AskKoraButton /> });
