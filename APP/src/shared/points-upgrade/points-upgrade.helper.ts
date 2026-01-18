import { ModalController } from '@ionic/angular';
import { PointsUpgradeModalComponent } from './points-upgrade.modal';

export type PointsUpgradeAction = 'upgrade' | 'cancel';

export async function openPointsUpgradeModal(
  modalCtrl: ModalController,
  cost: number,
  balance: number
): Promise<PointsUpgradeAction> {
  const modal = await modalCtrl.create({
    component: PointsUpgradeModalComponent,
    componentProps: { cost, balance },
    cssClass: 'upgrade-modal',
    backdropDismiss: true,
  });

  await modal.present();

  const { data, role } = await modal.onDidDismiss();

  if (role === 'backdrop') {
    return 'cancel';
  }

  return (data?.action as PointsUpgradeAction) || 'cancel';
}
