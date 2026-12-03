import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ChevronRightIcon, FolderIcon, SettingsIcon } from 'lucide-react';

import { useApp } from '@/app/providers/app-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const toggleTrackClass =
  "relative inline-block h-5 w-9 shrink-0 rounded-full bg-[#d8dbe0] transition peer-checked:bg-[#ff4f3b] peer-focus-visible:ring-3 peer-focus-visible:ring-[#ff8a7a]/40 after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-sm after:transition after:content-[''] peer-checked:after:translate-x-4";

export function SettingsPage() {
  const navigate = useNavigate();
  const {
    settings,
    settingsDraft,
    setSettingsDraft,
    paths,
    folderPicking,
    selectFolder,
    saveSettings,
  } = useApp();

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings, setSettingsDraft]);

  const handleSave = async () => {
    await saveSettings();
    navigate('/');
  };

  return (
    <>
      <div className="mb-8 flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#fff0ed] text-[#ff4f3b]">
          <SettingsIcon className="size-[19px]" />
        </div>
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.13em] text-[#ff523e]">Preferências</p>
          <h1 className="text-[30px] font-semibold tracking-[-.035em] text-[#171a22] sm:text-[36px]">Configurações</h1>
          <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[#7f8390]">Personalize seus downloads</p>
        </div>
      </div>

      <Card className="max-w-[560px] gap-0 rounded-[18px] border-[#e4e6eb] bg-white ring-0 shadow-[0_8px_32px_rgba(31,38,53,.06)]">
        <CardContent className="space-y-5 px-5 py-5 sm:px-6 sm:py-6">
          <div>
            <Label className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-[#666a75]">Pasta de destino</Label>
            <div className="flex h-11 items-center gap-2.5 rounded-xl border border-[#e2e4e8] bg-[#f8f9fa] px-3 text-[11px] text-[#60646f]">
              <FolderIcon className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{settingsDraft.downloadDir}</span>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => void selectFolder()}
                disabled={folderPicking}
                className="h-auto px-0 text-[11px] font-semibold text-[#ff4f3b] hover:bg-transparent hover:text-[#e0412f]"
              >
                {folderPicking ? 'Abrindo...' : 'Alterar'}
              </Button>
            </div>
          </div>

          <div>
            <Label htmlFor="simultaneous" className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-[#666a75]">
              Downloads simultâneos
            </Label>
            <Select
              value={String(settingsDraft.simultaneous)}
              onValueChange={(value) =>
                setSettingsDraft((current) => ({
                  ...current,
                  simultaneous: Number(value),
                }))
              }
            >
              <SelectTrigger id="simultaneous" className="h-11 w-full rounded-xl border-[#e2e4e8] bg-[#f8f9fa] text-[11px] text-[#4f535e] shadow-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 arquivo por vez</SelectItem>
                <SelectItem value="2">2 arquivos por vez</SelectItem>
                <SelectItem value="3">3 arquivos por vez</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="divide-y divide-[#eceef1] rounded-xl border border-[#e2e4e8] px-3">
            <Label className="flex cursor-pointer items-center justify-between gap-4 py-3.5 font-normal">
              <span>
                <span className="block text-[11px] font-medium text-[#424650]">Notificações</span>
                <span className="mt-0.5 block text-[9px] font-normal text-[#9a9da5]">Avisar quando um download terminar</span>
              </span>
              <Input
                type="checkbox"
                checked={settingsDraft.notifications}
                onChange={(event) =>
                  setSettingsDraft((current) => ({
                    ...current,
                    notifications: event.target.checked,
                  }))
                }
                className="peer sr-only h-px w-px p-0"
              />
              <span aria-hidden="true" className={toggleTrackClass} />
            </Label>
            <Label className="flex cursor-pointer items-center justify-between gap-4 py-3.5 font-normal">
              <span>
                <span className="block text-[11px] font-medium text-[#424650]">Abrir pasta automaticamente</span>
                <span className="mt-0.5 block text-[9px] font-normal text-[#9a9da5]">Abrir a pasta após concluir</span>
              </span>
              <Input
                type="checkbox"
                checked={settingsDraft.autoOpen}
                onChange={(event) =>
                  setSettingsDraft((current) => ({
                    ...current,
                    autoOpen: event.target.checked,
                  }))
                }
                className="peer sr-only h-px w-px p-0"
              />
              <span aria-hidden="true" className={toggleTrackClass} />
            </Label>
          </div>

          <Button onClick={() => void handleSave()} className="h-11 w-full rounded-xl bg-[#191c24] text-[11px] font-semibold text-white hover:bg-[#2a2d37]">
            Salvar configurações
          </Button>

          <div className="flex min-w-0 items-center justify-center gap-2 px-2 text-[9px] text-[#a0a3ab]">
            <ChevronRightIcon className="size-3 shrink-0" />
            <span className="truncate">Banco local: {paths.dbPath}</span>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
