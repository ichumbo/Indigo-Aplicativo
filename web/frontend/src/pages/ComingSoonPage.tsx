import { Wallet, CircleCheckBig, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { buttonClass } from '../components/ui/buttonClass';

const CONTENT = {
  financeiro: { title: 'Financeiro', icon: <Wallet size={20} />, text: 'Mensalidades, vencimentos e recebimentos por aluno. Em construção no portal; disponível no app do personal.' },
  checkins: { title: 'Check-ins', icon: <CircleCheckBig size={20} />, text: 'Presença e frequência dos alunos por dia. Em construção no portal; disponível no app do personal.' },
  rankings: { title: 'Rankings', icon: <Trophy size={20} />, text: 'Ranking de frequência e evolução da sua carteira. Em construção no portal; disponível no app do personal.' },
} as const;

export function ComingSoonPage({ section }: { section: keyof typeof CONTENT }) {
  const c = CONTENT[section];
  return (
    <>
      <div className="dc-page-head">
        <h1 className="dc-page-title">{c.title}</h1>
      </div>
      <Card>
        <EmptyState icon={c.icon} title="Em breve no portal" text={c.text} action={<Link to="/alunos" className={buttonClass('secondary')}>Ver alunos</Link>} />
      </Card>
    </>
  );
}
