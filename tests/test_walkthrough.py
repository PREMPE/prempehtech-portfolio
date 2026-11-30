"""Follow the actual published walkthrough data through real controls, without bypassing validation."""
import unittest
import test_level_two as fixtures

class WalkthroughTests(unittest.TestCase):
    setUpClass=classmethod(fixtures.LevelTwoTests.setUpClass.__func__)
    tearDownClass=classmethod(fixtures.LevelTwoTests.tearDownClass.__func__)
    setUp=fixtures.LevelTwoTests.setUp
    tearDown=fixtures.LevelTwoTests.tearDown
    app=fixtures.LevelTwoTests.app
    open_tool=fixtures.LevelTwoTests.open_tool

    def follow(self):
        p=self.page
        steps=p.evaluate('PrempehWalkthrough.steps()')
        win=None
        for s in steps:
            action=s.get('action')
            if action=='experiment':
                b=win.locator(f'[data-experiment-step="{s["experiment"]}"]');b.click()
                p.wait_for_function('(i)=>document.querySelector(`[data-experiment-step="${i}"]`).disabled && !document.querySelector(`[data-experiment-output="${i}"]`).textContent.includes("Not run yet")',arg=s['experiment'],timeout=20000)
                self.assertNotIn('could not finish',win.locator(f'[data-experiment-output="{s["experiment"]}"]').inner_text())
            elif action=='caseStudy':
                p.locator('[data-open-folder="Lab Workspace"]').dblclick()
                p.locator(f'[data-cyber-case="{s["caseId"]}"]').click()
                d=p.get_by_role('dialog',name='Integrated case study')
                tasks=p.evaluate('(id)=>PrempehDesktopLab.getScenario("cyber",id).tasks',s['caseId'])
                for i,t in enumerate(tasks):
                    form=d.locator('form').nth(i)
                    if t['type']=='command':
                        for command in t['required']:
                            form.get_by_label('Case command').fill(command)
                            form.get_by_role('button',name='Run case command').click()
                        continue
                    for key,label,kind,*rest in t['fields']:
                        field=form.get_by_label(label,exact=True)
                        if kind=='select':field.select_option(t['expected'][key])
                        else:field.fill(t['expected'][key])
                    form.get_by_role('button',name='Validate case step').click()
                    self.assertNotIn('Review the evidence',form.locator('[role=status]').inner_text())
                self.assertIn('Case study complete',d.inner_text())
                d.get_by_role('button',name='Return to current lab').click()
            elif action=='open':win=self.open_tool(s['app'])
            elif action=='service':win.locator(f'[data-cloud-service="{s["service"]}"]').click()
            elif action=='fields':
                for f in s['fields']:
                    field=win.locator(f'[data-field="{s["taskId"]}:{f["key"]}"]')
                    if f['fieldType']=='select':field.select_option(f['value'])
                    else:field.fill(f['value'])
            elif action=='apply':
                win.locator(f'[data-submit-task="{s["taskId"]}"]').click()
                self.assertTrue(p.evaluate('(id)=>PrempehDesktopLab.getRuntime().taskState[id]',s['taskId']),s)
            elif action=='command':
                entry=win.locator('form input');entry.fill(s['command']);entry.press('Enter')
                output=win.locator('[data-terminal-output]').inner_text().split(s['command'])[-1]
                self.assertNotIn('did not recognize',output,s)
            elif action=='ui':
                # Real Windows workflow: perform each click, right-click, double-click and entry.
                for op in s['ops']:
                    loc=p.locator(op['sel']).last if op['sel'].startswith('.rt-msgbox') else p.locator(op['sel']).first
                    kind=op['op']
                    if kind=='click':loc.click()
                    elif kind=='dblclick':loc.dblclick()
                    elif kind=='rclick':loc.click(button='right')
                    elif kind=='fill':loc.fill(op['value'])
                    elif kind=='select':loc.select_option(op['value'])
                    elif kind=='check':loc.check()
                    elif kind=='uncheck':loc.uncheck()
                    elif kind=='press':loc.press(op['value'])
            elif action=='note':pass
            elif action=='verify':self.assertTrue(p.evaluate('(id)=>PrempehDesktopLab.getRuntime().taskState[id]',s['taskId']),s)
        self.assertTrue(p.locator('#vmComplete').is_visible())

    def test_all_80_projects_complete_by_following_the_walkthrough(self):
        p=self.page
        p.evaluate("() => {window.labActivityEvents=[];window.addEventListener('prempeh-desktop-activity',e=>labActivityEvents.push(e.detail))}")
        for track in ['networking','sysadmin','cyber','cloud','integrated']:
            for slot in (list(range(16,26))+list(range(6,16)) if track=='cyber' else range(1,16)):
                with self.subTest(track=track,slot=slot):
                    p.locator(f'[data-project="{track}"][data-project-level="{slot}"]').click()
                    p.evaluate('labActivityEvents=[]')
                    self.follow()
                    activity=p.evaluate('labActivityEvents')
                    task_ids=p.evaluate('PrempehDesktopLab.getRuntime().current.data.tasks.map(t=>t.id)')
                    self.assertEqual(len(activity),len(task_ids))
                    self.assertEqual(set(activity[-1]['tasks']),set(task_ids))
                    evidence=p.evaluate('PrempehLabEnvironment.evidence()')
                    self.assertEqual({e['id'] for e in evidence},set(task_ids))
                    for e in evidence:
                        if 'commands' in e:
                            required=p.evaluate('(id)=>PrempehDesktopLab.getRuntime().current.data.tasks.find(t=>t.id===id).required',e['id'])
                            self.assertEqual(set(e['commands']),set(required))
                    self.assertTrue(all(x['track']==track and x['level']==slot for x in activity))
                    p.locator('#vmChoose').click();p.locator('#openWorkspaceBtn').click()

    def test_vlan_walkthrough_and_show_control_do_not_skip_learning(self):
        p=self.page;p.locator('[data-project=networking][data-project-level="3"]').click()
        p.locator('[data-open-folder="Network Tools"]').dblclick()
        p.locator('.vm-folder-item[data-app=switch]').click(button='right')
        p.locator('#workspaceContext').get_by_role('menuitem',name='Open',exact=True).click()
        self.assertTrue(p.locator('.vm-window[data-app=switch]').is_visible())
        p.locator('.vm-window[data-app=switch] .vm-close').click()
        steps=p.evaluate('PrempehWalkthrough.steps()')
        commands=[s['command'] for s in steps if s.get('action')=='command']
        self.assertIn('name users',commands);self.assertIn('name servers',commands)
        self.assertLess(commands.index('interface gi0/24'),commands.index('switchport mode trunk'))
        self.assertIn('switchport trunk allowed vlan 10,20',commands)
        p.locator('[data-coach-next]').click();p.locator('[data-coach-next]').click()
        p.locator('[data-coach-show]').click()
        self.assertTrue(p.locator('.vm-window[data-app=switch]').is_visible())
        self.assertFalse(any(p.evaluate('Object.values(PrempehDesktopLab.getRuntime().taskState)')))
        # Demonstration locates the router console input; it does not type the IOS command for the learner.
        index=next(i for i,s in enumerate(steps) if s.get('command')=='interface g0/0.10')
        p.evaluate('(i)=>PrempehWalkthrough.show(i)',index)
        field=p.locator('.vm-window[data-app=router] form input')
        self.assertTrue(field.evaluate('(e)=>document.activeElement===e'))
        self.assertEqual(field.input_value(),'')
        self.follow()
        p.locator('#vmReplay').click()
        self.assertIn('CURRENT STEP 1',p.locator('[data-guide-pane=procedure]').inner_text())

if __name__=='__main__':unittest.main()
